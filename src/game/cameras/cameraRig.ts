import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp } from '../../utils/math';
import type { VehiclePhysicsState } from '../vehicles/vehiclePhysics';
import {
  avoidCameraObstacles,
  CAMERA_PRESETS,
  clampHeadLook,
  computeChaseDynamicParams,
  computeCinematicShot,
  computeResponsiveCameraParams,
  type CameraModeId,
  type CameraObstacles,
} from './cameraMath';

export interface CameraRigOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  vehicleTarget: THREE.Vector3;
  isSoftwareGl: boolean;
  obstacles?: CameraObstacles;
  onCameraUserInteract?: () => void;
}

export interface CameraUpdateInput {
  dt: number;
  vehicleState: VehiclePhysicsState;
  isDriving: boolean;
  throttleActive: boolean;
}

const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();
const _rotatedOffset = new THREE.Vector3();
const _rotatedLook = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _lookDir = new THREE.Vector3();
const _eulerHead = new THREE.Euler(0, 0, 0, 'YXZ');
const _vehicleQuat = new THREE.Quaternion();
const _bodyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _safeAnchor = { x: 0, y: 0, z: 0 };
const _safeDesired = { x: 0, y: 0, z: 0 };
const _prevSafeAnchor = new THREE.Vector3();

/**
 * Professional five-mode driving camera controller:
 * - Chase: dynamic speed distance/FOV, accel/brake response, subtle drift swing, suspension heave, collision avoidance
 * - Cockpit: driver eye-level interior view with clamped pointer/touch head look
 * - Cinematic: smoothly blended exterior tracking shots (front 3/4, side, rear, low sweep)
 * - Profile: side tracking view framing the full coupe stance
 * - Aerial: elevated world-aligned corridor overview with zoom
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;

  private readonly domElement: HTMLElement;
  private readonly obstacles?: CameraObstacles;
  private readonly isSoftwareGl: boolean;
  private readonly onCameraUserInteract?: () => void;

  private readonly vehicleAnchor = new THREE.Vector3();
  private readonly vehicleGroundPos = new THREE.Vector3();
  private readonly prevAnchor = new THREE.Vector3();
  private vehicleHeadingRad = 0;

  private activeMode: CameraModeId = 'chase';
  private aspect = 16 / 9;
  private isTransitioning = false;
  private transitionAlpha = 0;
  private userOrbitActive = false;
  private userOrbitCooldown = 0;
  private hasInitialized = false;
  private baseTargetFov = CAMERA_PRESETS.chase.baseFov;

  // Cinematic auto-tracking clock
  private cinematicElapsedSec = 0;

  // Cockpit pointer/touch head-look state
  private headYawRad = 0;
  private headPitchRad = 0;
  private headTargetYawRad = 0;
  private headTargetPitchRad = 0;
  private headDragActive = false;
  private headPointerId: number | null = null;
  private headLastX = 0;
  private headLastY = 0;
  private headRecenterCooldown = 0;

  // Filtered chase motion values to keep transitions silky smooth
  private filteredExtraDist = 0;
  private filteredLatOffset = 0;
  private filteredSuspY = 0;
  private filteredFovOffset = 0;

  constructor(options: CameraRigOptions) {
    this.camera = options.camera;
    this.domElement = options.domElement;
    this.obstacles = options.obstacles;
    this.isSoftwareGl = options.isSoftwareGl;
    this.onCameraUserInteract = options.onCameraUserInteract;

    // Prevent unwanted browser scrolling/pinch-zoom while dragging or zooming camera
    this.domElement.style.touchAction = 'none';

    this.vehicleAnchor.copy(options.vehicleTarget);
    this.vehicleGroundPos.set(options.vehicleTarget.x, 0, options.vehicleTarget.z);
    this.prevAnchor.copy(options.vehicleTarget);

    this.controls = new OrbitControls(this.camera, this.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = !options.isSoftwareGl;
    this.controls.dampingFactor = 0.085;
    this.controls.minDistance = CAMERA_PRESETS.chase.minDistance;
    this.controls.maxDistance = CAMERA_PRESETS.chase.maxDistance;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.484; // Keep camera safely above asphalt

    this.controls.addEventListener('start', () => {
      if (this.activeMode === 'cockpit') return;
      this.isTransitioning = false;
      this.userOrbitActive = true;
      this.userOrbitCooldown = this.activeMode === 'cinematic' ? 4.2 : 2.6;
      this.onCameraUserInteract?.();
    });

    this.controls.addEventListener('end', () => {
      if (this.activeMode === 'cockpit') return;
      this.userOrbitCooldown = this.activeMode === 'cinematic' ? 3.8 : 2.4;
    });

    // Pointer listeners for clamped driver head-look in Cockpit mode (works for mouse & touch)
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.domElement.addEventListener('pointercancel', this.handlePointerUp);

    this.applyPresetImmediate('chase');
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (this.activeMode !== 'cockpit' || !e.isPrimary) return;
    this.headDragActive = true;
    this.headPointerId = e.pointerId;
    this.headLastX = e.clientX;
    this.headLastY = e.clientY;
    this.headRecenterCooldown = 2.0;
    try {
      this.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
    this.onCameraUserInteract?.();
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.activeMode !== 'cockpit' || !this.headDragActive || e.pointerId !== this.headPointerId) {
      return;
    }
    const dx = e.clientX - this.headLastX;
    const dy = e.clientY - this.headLastY;
    this.headLastX = e.clientX;
    this.headLastY = e.clientY;

    const sensitivity = 0.0042;
    const clamped = clampHeadLook(
      this.headTargetYawRad - dx * sensitivity,
      this.headTargetPitchRad - dy * sensitivity
    );
    this.headTargetYawRad = clamped.yawRad;
    this.headTargetPitchRad = clamped.pitchRad;
    this.headRecenterCooldown = 2.0;
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.headPointerId) return;
    this.headDragActive = false;
    this.headPointerId = null;
    this.headRecenterCooldown = 1.6;
  };

  public getMode(): CameraModeId {
    return this.activeMode;
  }

  public setAspect(aspect: number): void {
    this.aspect = Math.max(0.35, aspect);
    this.camera.aspect = this.aspect;
    const preset = CAMERA_PRESETS[this.activeMode];
    const responsive = computeResponsiveCameraParams(preset.baseFov, this.aspect);
    this.baseTargetFov = responsive.fov;
    if (!this.isTransitioning && this.activeMode !== 'cinematic') {
      this.camera.fov = this.baseTargetFov;
    }
    this.camera.updateProjectionMatrix();
  }

  public syncVehiclePose(pos: THREE.Vector3, headingRad: number, groundY = 0): void {
    this.vehicleAnchor.copy(pos);
    this.vehicleGroundPos.set(pos.x, groundY, pos.z);
    this.vehicleHeadingRad = headingRad;
  }

  private configureControlsForMode(mode: CameraModeId): void {
    const preset = CAMERA_PRESETS[mode];
    const isCockpit = mode === 'cockpit';
    this.controls.enabled = !isCockpit;
    this.controls.minDistance = preset.minDistance;
    this.controls.maxDistance = preset.maxDistance;
    this.controls.minPolarAngle = mode === 'overhead' ? 0.22 : 0.14;
    this.controls.maxPolarAngle = mode === 'overhead' ? 1.25 : Math.PI * 0.484;
  }

  private computeCockpitGoals(vehicleState?: VehiclePhysicsState): void {
    const preset = CAMERA_PRESETS.cockpit;
    const responsive = computeResponsiveCameraParams(preset.baseFov, this.aspect);
    this.baseTargetFov = responsive.fov;

    const pitch = vehicleState?.pitchRad ?? 0;
    const roll = vehicleState?.rollRad ?? 0;
    const heave = vehicleState?.heaveM ?? 0;

    // Position camera inside bodyGroup's frame (affected by subtle suspension pitch/roll/heave)
    _bodyEuler.set(pitch * 0.65, this.vehicleHeadingRad, roll * 0.65, 'YXZ');
    _vehicleQuat.setFromEuler(_bodyEuler);

    _rotatedOffset.set(preset.offset.x, preset.offset.y, preset.offset.z).applyQuaternion(_vehicleQuat);
    _goalPos.set(
      this.vehicleGroundPos.x + _rotatedOffset.x,
      this.vehicleGroundPos.y + heave * 0.8 + _rotatedOffset.y,
      this.vehicleGroundPos.z + _rotatedOffset.z
    );

    // Apply clamped driver head look relative to vehicle heading
    _eulerHead.set(
      -0.095 + this.headPitchRad + pitch * 0.45,
      this.vehicleHeadingRad + this.headYawRad,
      roll * 0.35,
      'YXZ'
    );
    _lookDir.set(0, 0, -1).applyEuler(_eulerHead);
    _goalTarget.copy(_goalPos).addScaledVector(_lookDir, 18);
  }

  private computePresetGoals(mode: CameraModeId): void {
    if (mode === 'cockpit') {
      this.computeCockpitGoals();
      return;
    }

    if (mode === 'cinematic') {
      const shot = computeCinematicShot(this.cinematicElapsedSec);
      const responsive = computeResponsiveCameraParams(shot.fov, this.aspect);
      this.baseTargetFov = responsive.fov;

      _rotatedOffset.set(
        shot.offset.x * responsive.distanceMultiplier,
        shot.offset.y * (1 + (responsive.distanceMultiplier - 1) * 0.45),
        shot.offset.z * responsive.distanceMultiplier
      );
      _rotatedLook.set(shot.lookOffset.x, shot.lookOffset.y, shot.lookOffset.z);

      _rotatedOffset.applyAxisAngle(_upAxis, this.vehicleHeadingRad);
      _rotatedLook.applyAxisAngle(_upAxis, this.vehicleHeadingRad);

      _goalPos.copy(this.vehicleAnchor).add(_rotatedOffset);
      _goalTarget.copy(this.vehicleAnchor).add(_rotatedLook);
      this.applyObstacleAvoidanceToGoal();
      return;
    }

    const preset = CAMERA_PRESETS[mode];
    const responsive = computeResponsiveCameraParams(preset.baseFov, this.aspect);
    this.baseTargetFov = responsive.fov;

    let ox = preset.offset.x * responsive.distanceMultiplier;
    let oy = preset.offset.y * (1 + (responsive.distanceMultiplier - 1) * 0.5);
    let oz = preset.offset.z * responsive.distanceMultiplier;
    let lx = preset.lookOffset.x;
    const ly = preset.lookOffset.y;
    const lz = preset.lookOffset.z;

    if (mode === 'chase') {
      ox += this.filteredLatOffset;
      oy += this.filteredSuspY;
      oz += this.filteredExtraDist;
      lx += this.filteredLatOffset * 0.25;
    }

    _rotatedOffset.set(ox, oy, oz);
    _rotatedLook.set(lx, ly, lz);

    // Rotate camera offsets with car heading (Aerial stays world-aligned for navigation clarity)
    if (mode !== 'overhead') {
      _rotatedOffset.applyAxisAngle(_upAxis, this.vehicleHeadingRad);
      _rotatedLook.applyAxisAngle(_upAxis, this.vehicleHeadingRad);
    }

    _goalPos.copy(this.vehicleAnchor).add(_rotatedOffset);
    _goalTarget.copy(this.vehicleAnchor).add(_rotatedLook);

    if (mode !== 'overhead') {
      this.applyObstacleAvoidanceToGoal();
    }
  }

  private applyObstacleAvoidanceToGoal(): void {
    _safeAnchor.x = this.vehicleAnchor.x;
    _safeAnchor.y = this.vehicleAnchor.y + 0.55;
    _safeAnchor.z = this.vehicleAnchor.z;
    _safeDesired.x = _goalPos.x;
    _safeDesired.y = _goalPos.y;
    _safeDesired.z = _goalPos.z;
    const safe = avoidCameraObstacles(_safeAnchor, _safeDesired, this.obstacles, 0.62);
    _goalPos.set(safe.x, safe.y, safe.z);
  }

  public applyPresetImmediate(mode: CameraModeId): void {
    this.activeMode = mode;
    this.userOrbitActive = false;
    this.userOrbitCooldown = 0;
    this.headYawRad = 0;
    this.headPitchRad = 0;
    this.headTargetYawRad = 0;
    this.headTargetPitchRad = 0;
    this.headDragActive = false;
    this.configureControlsForMode(mode);
    this.computePresetGoals(mode);
    this.camera.position.copy(_goalPos);
    if (mode === 'cockpit') {
      this.camera.lookAt(_goalTarget);
    } else {
      this.controls.target.copy(_goalTarget);
      this.controls.update();
    }
    this.prevAnchor.copy(this.vehicleAnchor);
    this.camera.fov = this.baseTargetFov;
    this.camera.updateProjectionMatrix();
    this.isTransitioning = false;
    this.transitionAlpha = 1;
    this.hasInitialized = true;
  }

  public setMode(mode: CameraModeId): void {
    const modeChanged = this.activeMode !== mode;
    this.activeMode = mode;
    this.userOrbitActive = false;
    this.userOrbitCooldown = 0;
    this.headTargetYawRad = 0;
    this.headTargetPitchRad = 0;
    this.headDragActive = false;
    if (mode === 'cinematic' && modeChanged) {
      this.cinematicElapsedSec = 0;
    }

    this.configureControlsForMode(mode);
    this.computePresetGoals(mode);

    if (!this.hasInitialized || this.isSoftwareGl) {
      this.applyPresetImmediate(mode);
      return;
    }

    // Begin smooth damped interpolation without hard snapping
    this.isTransitioning = true;
    this.transitionAlpha = 0;
  }

  public reset(): void {
    this.headYawRad = 0;
    this.headPitchRad = 0;
    this.headTargetYawRad = 0;
    this.headTargetPitchRad = 0;
    this.setMode(this.activeMode);
  }

  /**
   * Advances vehicle tracking, smooth transitions, dynamic chase motion,
   * cinematic shot cycling, cockpit head look, and collision avoidance.
   */
  public update(input: CameraUpdateInput): boolean {
    const safeDt = clamp(input.dt, 0, 0.05);
    const s = input.vehicleState;
    const isDriving = input.isDriving;
    let changed = false;

    // 1. Update dynamic Chase motion filters (speed pullback, accel/brake, drift swing, suspension)
    const chaseDyn = computeChaseDynamicParams({
      forwardSpeedMs: s.forwardSpeedMs,
      lateralSpeedMs: s.lateralSpeedMs,
      yawRateRad: s.yawRateRad,
      slipRatio: s.slipRatio,
      pitchRad: s.pitchRad,
      rollRad: s.rollRad,
      heaveM: s.heaveM,
      isBraking: s.isBraking,
      throttleActive: input.throttleActive,
    });
    const filterAlpha = 1 - Math.exp(-5.0 * safeDt);
    this.filteredExtraDist += (chaseDyn.extraDistanceM - this.filteredExtraDist) * filterAlpha;
    this.filteredLatOffset += (chaseDyn.lateralOffsetM - this.filteredLatOffset) * filterAlpha;
    this.filteredSuspY += (chaseDyn.suspensionYOffsetM - this.filteredSuspY) * filterAlpha;
    this.filteredFovOffset += (chaseDyn.fovOffsetDeg - this.filteredFovOffset) * filterAlpha;

    // 2. Advance cinematic shot clock continuously when in Cinematic mode
    if (this.activeMode === 'cinematic' && !this.userOrbitActive) {
      this.cinematicElapsedSec += safeDt;
    }

    // 3. Carry both camera and orbit target along with vehicle delta so camera never detaches
    _delta.subVectors(this.vehicleAnchor, this.prevAnchor);
    if (_delta.lengthSq() > 1e-8) {
      this.camera.position.add(_delta);
      this.controls.target.add(_delta);
      this.prevAnchor.copy(this.vehicleAnchor);
      changed = true;
    }

    // 4. Handle Cockpit first-person mode directly with clamped head look
    if (this.activeMode === 'cockpit') {
      if (!this.headDragActive && (this.headRecenterCooldown > 0 || isDriving)) {
        this.headRecenterCooldown = Math.max(0, this.headRecenterCooldown - safeDt);
        if (this.headRecenterCooldown <= 0 && isDriving) {
          this.headTargetYawRad = 0;
          this.headTargetPitchRad = 0;
        }
      }
      const headAlpha = 1 - Math.exp(-10 * safeDt);
      this.headYawRad += (this.headTargetYawRad - this.headYawRad) * headAlpha;
      this.headPitchRad += (this.headTargetPitchRad - this.headPitchRad) * headAlpha;

      this.computeCockpitGoals(s);
      if (this.isTransitioning) {
        this.transitionAlpha = Math.min(1, this.transitionAlpha + safeDt * 2.2);
        const lerpAlpha = 1 - Math.exp(-9.0 * safeDt);
        this.camera.position.lerp(_goalPos, lerpAlpha);
        this.controls.target.lerp(_goalTarget, lerpAlpha);
        this.camera.lookAt(this.controls.target);
        if (this.camera.position.distanceTo(_goalPos) < 0.025) {
          this.camera.position.copy(_goalPos);
          this.camera.lookAt(_goalTarget);
          this.isTransitioning = false;
        }
      } else {
        this.camera.position.copy(_goalPos);
        this.camera.lookAt(_goalTarget);
      }

      const desiredFov = this.baseTargetFov + clamp(chaseDyn.fovOffsetDeg * 0.45, -1, 4.5);
      if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, 1 - Math.exp(-6 * safeDt));
        this.camera.updateProjectionMatrix();
      }
      return true;
    }

    // 5. Auto-recenter gently after user stops orbiting in Chase / Cinematic mode
    if (this.userOrbitActive && (this.activeMode === 'cinematic' || (isDriving && this.activeMode === 'chase'))) {
      this.userOrbitCooldown = Math.max(0, this.userOrbitCooldown - safeDt);
      if (this.userOrbitCooldown <= 0) {
        this.userOrbitActive = false;
      }
    }

    // 6. Exterior mode positioning: smooth preset transition, cinematic sweep, or follow tracking
    if (this.isTransitioning) {
      this.computePresetGoals(this.activeMode);
      const alpha = 1 - Math.exp(-6.8 * safeDt);
      this.camera.position.lerp(_goalPos, alpha);
      this.controls.target.lerp(_goalTarget, alpha);
      if (
        this.camera.position.distanceTo(_goalPos) < 0.035 &&
        this.controls.target.distanceTo(_goalTarget) < 0.035
      ) {
        this.camera.position.copy(_goalPos);
        this.controls.target.copy(_goalTarget);
        this.isTransitioning = false;
      }
      changed = true;
    } else if (!this.userOrbitActive && (this.activeMode === 'cinematic' || isDriving || Math.abs(s.forwardSpeedMs) > 0.2)) {
      this.computePresetGoals(this.activeMode);
      const followRate =
        this.activeMode === 'chase'
          ? 6.4
          : this.activeMode === 'cinematic'
          ? 4.6
          : 7.5;
      const alpha = this.isSoftwareGl ? 0.65 : 1 - Math.exp(-followRate * safeDt);
      this.camera.position.lerp(_goalPos, alpha);
      this.controls.target.lerp(_goalTarget, alpha);
      changed = true;
    }

    // 7. Run obstacle collision clamp even during manual user orbit (never clip into buildings!)
    if (this.userOrbitActive && this.activeMode !== 'overhead' && this.obstacles) {
      _prevSafeAnchor.copy(this.camera.position);
      _safeAnchor.x = this.vehicleAnchor.x;
      _safeAnchor.y = this.vehicleAnchor.y + 0.55;
      _safeAnchor.z = this.vehicleAnchor.z;
      _safeDesired.x = this.camera.position.x;
      _safeDesired.y = this.camera.position.y;
      _safeDesired.z = this.camera.position.z;
      const safe = avoidCameraObstacles(_safeAnchor, _safeDesired, this.obstacles, 0.55);
      if (
        Math.abs(safe.x - _prevSafeAnchor.x) > 0.005 ||
        Math.abs(safe.y - _prevSafeAnchor.y) > 0.005 ||
        Math.abs(safe.z - _prevSafeAnchor.z) > 0.005
      ) {
        this.camera.position.set(safe.x, safe.y, safe.z);
        changed = true;
      }
    }

    // 8. Speed-dependent dynamic FOV kick
    const fovScale = this.activeMode === 'chase' ? 1.0 : this.activeMode === 'overhead' ? 0.2 : 0.35;
    const desiredFov = this.baseTargetFov + this.filteredFovOffset * fovScale;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, 1 - Math.exp(-6.0 * safeDt));
      this.camera.updateProjectionMatrix();
      changed = true;
    }

    const controlsChanged = this.controls.update();
    return changed || controlsChanged;
  }

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.domElement.removeEventListener('pointercancel', this.handlePointerUp);
    this.controls.dispose();
  }
}
