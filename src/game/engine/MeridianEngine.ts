import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VEHICLE_SPAWN } from '../../config/appConfig';
import { disposeObject3D } from '../../utils/dispose';
import { CAMERA_PRESET_ORDER, type CameraModeId } from '../cameras/cameraMath';
import { CameraRig } from '../cameras/cameraRig';
import { InputManager } from '../controls/inputManager';
import type { VehicleInputState } from '../controls/types';
import { MeridianAudioEngine } from '../audio/audioEngine';
import { getNearbyGasStation } from '../navigation/gpsRouter';
import type { GameSettings } from '../settings/gameSettings';
import { TrafficRenderer } from '../traffic/trafficRenderer';
import { TrafficSystem } from '../traffic/trafficSystem';
import type { TrafficDensity } from '../traffic/types';
import { CollisionWorld } from '../world/collisionWorld';
import { buildUrbanEnvironment, type UrbanEnvironment } from '../world/environment';
import { MAIN_LANE_CENTERS } from '../world/roadLayout';
import { getDistrictAt, getWorldMapData } from '../world/worldNetwork';
import { createCustomVehicle, type CustomVehicleRig } from '../vehicles/createVehicleVariants';
import { SkidMarkPool } from '../vehicles/skidMarks';
import {
  DEFAULT_CUSTOMIZATION,
  getVehicleEntry,
  type VehicleCustomization,
  type VehicleId,
} from '../vehicles/vehicleCatalog';
import { VehiclePhysics, type VehicleTelemetry } from '../vehicles/vehiclePhysics';
import {
  detectMobileViewport,
  getRecommendedPreset,
  resolveGraphicsSettings,
  type GraphicsPresetId,
} from './graphicsConfig';
import { detectSoftwareWebGL } from './softwareGl';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

export interface MeridianEngineCallbacks {
  onProgress?: (progress: number, label: string) => void;
  onReady?: (initialPreset: GraphicsPresetId, initialTrafficDensity?: TrafficDensity) => void;
  onCameraModeChange?: (mode: CameraModeId) => void;
  onTrafficDensityChange?: (density: TrafficDensity) => void;
  onTelemetryChange?: (telemetry: VehicleTelemetry) => void;
  onPauseChange?: (paused: boolean) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

const _carAnchor = new THREE.Vector3();
const _sunOffset = new THREE.Vector3();

/**
 * Core headless 3D game engine for Meridian Drive.
 * Orchestrates rendering, procedural city, dynamic vehicle physics, collision world,
 * skid marks, headlights, follow camera rig, graphics presets, and pause state.
 */
export class MeridianEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: MeridianEngineCallbacks;
  private readonly isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private cameraRig!: CameraRig;
  private textures!: ProceduralTextureSet;
  private environment!: UrbanEnvironment;
  private heroCar!: CustomVehicleRig;
  private vehiclePhysics!: VehiclePhysics;
  private collisionWorld!: CollisionWorld;
  private skidMarks!: SkidMarkPool;
  private inputManager!: InputManager;
  private trafficSystem!: TrafficSystem;
  private trafficRenderer!: TrafficRenderer;
  private audioEngine = new MeridianAudioEngine();
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private currentPreset: GraphicsPresetId = 'high';
  private currentVehicleId: VehicleId = 'meridian-gt';
  private currentCustomization: VehicleCustomization = { ...DEFAULT_CUSTOMIZATION };
  private currentShadowQuality: GameSettings['shadowQuality'] = 'auto';
  private currentRenderDistance: GameSettings['renderDistance'] = 'medium';
  private isRefueling = false;
  private nearbyGasStationName: string | null = null;
  private headlightsOn = true;
  private paused = false;
  private loopRunning = false;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private lastTelemetryPush = 0;
  private lastTelemetryKey = '';
  private hardwareMaxAnisotropy = 4;

  constructor(container: HTMLElement, callbacks: MeridianEngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
  }

  public setInitialSettings(settings: GameSettings): void {
    this.currentVehicleId = settings.selectedVehicleId;
    this.currentCustomization = { ...settings.customization };
    this.currentShadowQuality = settings.shadowQuality;
    this.currentRenderDistance = settings.renderDistance;
    if (settings.preferredGraphicsPreset) {
      this.currentPreset = settings.preferredGraphicsPreset;
    }
    this.audioEngine.setVolumes({
      master: settings.masterVolume,
      engine: settings.engineVolume,
      traffic: settings.trafficVolume,
      environment: settings.environmentVolume,
    });
  }

  public init(): void {
    if (this.disposed) return;

    this.callbacks.onProgress?.(15, 'Initializing renderer');

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const isMobile = detectMobileViewport(width, coarsePointer);

    this.currentPreset = getRecommendedPreset({
      isMobile,
      isSoftwareGl: this.isSoftwareGl,
    });

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);

    this.hardwareMaxAnisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.renderer.domElement.setAttribute('data-testid', 'meridian-canvas');
    this.renderer.domElement.setAttribute('aria-label', 'Meridian Drive 3D viewport');
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Procedural studio environment reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmremGenerator.dispose();

    this.callbacks.onProgress?.(40, 'Generating surface textures');
    this.textures = createProceduralTextures(this.hardwareMaxAnisotropy);

    this.callbacks.onProgress?.(64, 'Building urban boulevard');
    this.environment = buildUrbanEnvironment(this.scene, this.textures);
    _sunOffset.copy(this.environment.sunDirection).multiplyScalar(95);

    this.callbacks.onProgress?.(82, 'Preparing vehicle physics');
    this.collisionWorld = new CollisionWorld(this.environment.content);
    this.environment.chunkManager.update(VEHICLE_SPAWN.x, VEHICLE_SPAWN.z, true);
    const initialEntry = getVehicleEntry(this.currentVehicleId);
    this.vehiclePhysics = new VehiclePhysics(initialEntry.profile, VEHICLE_SPAWN);

    this.heroCar = createCustomVehicle(
      this.currentVehicleId,
      this.textures.contactShadowMap,
      this.currentCustomization
    );
    this.heroCar.applyPhysicsState(this.vehiclePhysics.state, this.headlightsOn);
    this.scene.add(this.heroCar.root);

    this.skidMarks = new SkidMarkPool(260);
    this.scene.add(this.skidMarks.mesh);

    // Phase 5 intelligent AI traffic system aligned with full Phase 4 road graph
    const initialTrafficDensity: TrafficDensity = isMobile ? 'low' : 'medium';
    this.trafficSystem = new TrafficSystem(
      [
        { id: 'nb_inner', directionZ: -1, centerX: MAIN_LANE_CENTERS.northboundInner, speedLimitMs: 16 },
        { id: 'nb_outer', directionZ: -1, centerX: MAIN_LANE_CENTERS.northboundOuter, speedLimitMs: 14 },
        { id: 'sb_inner', directionZ: 1, centerX: MAIN_LANE_CENTERS.southboundInner, speedLimitMs: 16 },
        { id: 'sb_outer', directionZ: 1, centerX: MAIN_LANE_CENTERS.southboundOuter, speedLimitMs: 14 },
      ],
      initialTrafficDensity,
      isMobile
    );
    this.trafficSystem.seedInitialTraffic({
      x: VEHICLE_SPAWN.x,
      y: VEHICLE_SPAWN.y,
      z: VEHICLE_SPAWN.z,
      vx: 0,
      vz: 0,
      headingRad: VEHICLE_SPAWN.headingRad,
      radius: 1.25,
    });
    this.trafficRenderer = new TrafficRenderer();
    this.trafficRenderer.sync(this.trafficSystem.getAgents(), this.trafficSystem.getSignals());
    this.scene.add(this.trafficRenderer.group);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 1600);
    _carAnchor.set(VEHICLE_SPAWN.x, 0.65, VEHICLE_SPAWN.z);
    this.cameraRig = new CameraRig({
      camera: this.camera,
      domElement: this.renderer.domElement,
      vehicleTarget: _carAnchor,
      isSoftwareGl: this.isSoftwareGl,
      obstacles: {
        buildings: this.collisionWorld.buildings,
        cylinders: this.collisionWorld.cylinders,
      },
    });
    this.cameraRig.setAspect(width / height);
    this.cameraRig.controls.addEventListener('change', this.ensureFrameLoop);

    this.applyGraphicsPreset(this.currentPreset);

    this.inputManager = new InputManager({
      onCycleCamera: () => this.cycleCameraMode(),
      onResetCar: () => this.resetCar(),
      onToggleHeadlights: () => this.toggleHeadlights(),
      onTogglePause: () => this.togglePause(),
    });
    this.inputManager.attach();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('orientationchange', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitTelemetry(true);
    this.renderer.render(this.scene, this.camera);
    this.callbacks.onProgress?.(100, 'Ready');
    this.callbacks.onReady?.(this.currentPreset, this.trafficSystem.getDensity());

    this.ensureFrameLoop();
  }

  public setTouchInput(partial: Partial<VehicleInputState>): void {
    const active =
      (partial.throttle ?? 0) > 0.01 ||
      (partial.brake ?? 0) > 0.01 ||
      Math.abs(partial.steering ?? 0) > 0.01 ||
      Boolean(partial.handbrake);
    if (active) {
      this.audioEngine.unlock();
    }
    this.inputManager?.setTouchInput(partial);
  }

  public unlockAudio(): void {
    this.audioEngine.unlock();
  }

  public selectVehicle(vehicleId: VehicleId, customization: VehicleCustomization): void {
    if (this.disposed) return;
    const entry = getVehicleEntry(vehicleId);
    this.currentVehicleId = entry.id;
    this.currentCustomization = { ...customization };
    this.vehiclePhysics.setProfile(entry.profile, true);

    if (this.heroCar.vehicleId !== entry.id) {
      this.scene.remove(this.heroCar.root);
      this.heroCar.dispose();
      this.heroCar = createCustomVehicle(entry.id, this.textures.contactShadowMap, this.currentCustomization);
      this.heroCar.setCockpitMode(this.cameraRig.getMode() === 'cockpit');
      this.scene.add(this.heroCar.root);
    } else {
      this.heroCar.applyCustomization(this.currentCustomization);
    }
    this.heroCar.applyPhysicsState(this.vehiclePhysics.state, this.headlightsOn);
    this.emitTelemetry(true);
    this.ensureFrameLoop();
  }

  public applyCustomization(customization: VehicleCustomization): void {
    if (this.disposed) return;
    this.currentCustomization = { ...customization };
    this.heroCar?.applyCustomization(this.currentCustomization);
    this.ensureFrameLoop();
  }

  public applyGameSettings(settings: GameSettings): void {
    if (this.disposed) return;
    this.currentShadowQuality = settings.shadowQuality;
    this.currentRenderDistance = settings.renderDistance;
    this.vehiclePhysics?.setSteeringSensitivity(settings.keyboardSensitivity);
    this.audioEngine.setVolumes({
      master: settings.masterVolume,
      engine: settings.engineVolume,
      traffic: settings.trafficVolume,
      environment: settings.environmentVolume,
    });
    this.applyGraphicsPreset(this.currentPreset);
  }

  public refuelCar(): void {
    this.vehiclePhysics?.refuel(100);
    this.emitTelemetry(true);
  }

  public getGraphicsPreset(): GraphicsPresetId {
    return this.currentPreset;
  }

  public getCameraMode(): CameraModeId {
    return this.cameraRig.getMode();
  }

  public getHeadlightsOn(): boolean {
    return this.headlightsOn;
  }

  public isPausedState(): boolean {
    return this.paused;
  }

  public getTrafficLaneCount(): number {
    return this.trafficSystem.getLanes().length;
  }

  public getTrafficDensity(): TrafficDensity {
    return this.trafficSystem?.getDensity() ?? 'medium';
  }

  public getTrafficStats() {
    return this.trafficSystem?.getStats() ?? {
      activeCount: 0,
      maxCount: 0,
      density: 'off' as TrafficDensity,
      brakingCount: 0,
    };
  }

  public setTrafficDensity(density: TrafficDensity): void {
    if (this.disposed || !this.trafficSystem) return;
    const s = this.vehiclePhysics.state;
    this.trafficSystem.setDensity(density, {
      x: s.x,
      y: s.y,
      z: s.z,
      vx: s.vx,
      vz: s.vz,
      headingRad: s.headingRad,
      radius: 1.25,
    });
    this.trafficRenderer?.sync(this.trafficSystem.getAgents(), this.trafficSystem.getSignals());
    this.callbacks.onTrafficDensityChange?.(density);
    this.ensureFrameLoop();
  }

  public getCurrentDistrict() {
    const s = this.vehiclePhysics.state;
    return getDistrictAt(s.x, s.z);
  }

  public getWorldMapData() {
    return getWorldMapData();
  }

  public getChunkStats() {
    return this.environment?.chunkManager.getStats() ?? {
      totalChunks: 0,
      visibleChunks: 0,
      highDetailChunks: 0,
    };
  }

  public setCameraMode(mode: CameraModeId): void {
    if (this.disposed) return;
    this.heroCar.setCockpitMode(mode === 'cockpit');
    this.heroCar.applyPhysicsState(this.vehiclePhysics.state, this.headlightsOn);
    this.cameraRig.setMode(mode);
    this.callbacks.onCameraModeChange?.(mode);
    this.ensureFrameLoop();
  }

  public cycleCameraMode(): void {
    const idx = CAMERA_PRESET_ORDER.indexOf(this.cameraRig.getMode());
    const next = CAMERA_PRESET_ORDER[(idx + 1) % CAMERA_PRESET_ORDER.length];
    this.setCameraMode(next);
  }

  public toggleHeadlights(): void {
    if (this.disposed) return;
    this.headlightsOn = !this.headlightsOn;
    this.heroCar.applyPhysicsState(this.vehiclePhysics.state, this.headlightsOn);
    this.emitTelemetry(true);
    this.ensureFrameLoop();
  }

  public setPaused(paused: boolean): void {
    if (this.disposed || this.paused === paused) return;
    this.paused = paused;
    this.inputManager?.setPaused(paused);
    this.lastTimestamp = 0;
    this.callbacks.onPauseChange?.(paused);
    if (!paused) {
      this.ensureFrameLoop();
    }
  }

  public togglePause(): void {
    this.setPaused(!this.paused);
  }

  public resetCar(): void {
    if (this.disposed) return;
    this.vehiclePhysics.reset();
    this.skidMarks.clear();
    this.inputManager?.clearAllInputs();

    const s = this.vehiclePhysics.state;
    this.heroCar.applyPhysicsState(s, this.headlightsOn);
    _carAnchor.set(s.x, s.y + 0.65, s.z);
    this.cameraRig.syncVehiclePose(_carAnchor, s.headingRad, s.y);
    this.cameraRig.applyPresetImmediate(this.cameraRig.getMode());
    this.environment.chunkManager.update(s.x, s.z, true);
    this.updateShadowFrustum(s.x, s.z);

    if (this.paused) {
      this.setPaused(false);
    }

    this.emitTelemetry(true);
    this.ensureFrameLoop();
  }

  public resetCamera(): void {
    if (this.disposed) return;
    this.cameraRig.reset();
    this.ensureFrameLoop();
  }

  public applyGraphicsPreset(presetId: GraphicsPresetId): void {
    if (this.disposed) return;
    this.currentPreset = presetId;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const isMobile = detectMobileViewport(width, coarsePointer);

    const resolved = resolveGraphicsSettings(presetId, {
      isMobile,
      isSoftwareGl: this.isSoftwareGl,
      devicePixelRatio: window.devicePixelRatio || 1,
      hardwareMaxAnisotropy: this.hardwareMaxAnisotropy,
    });

    this.renderer.setPixelRatio(resolved.pixelRatio);
    this.renderer.toneMappingExposure = resolved.toneMappingExposure;

    const shadowStateChanged = this.renderer.shadowMap.enabled !== resolved.shadowsEnabled;
    const effectiveShadowsEnabled =
      this.currentShadowQuality === 'off'
        ? false
        : this.currentShadowQuality === 'auto'
        ? resolved.shadowsEnabled
        : !this.isSoftwareGl;
    const effectiveShadowSize =
      this.currentShadowQuality === 'high'
        ? 2048
        : this.currentShadowQuality === 'medium'
        ? 1024
        : resolved.shadowMapSize;

    this.renderer.shadowMap.enabled = effectiveShadowsEnabled;
    this.environment.sunLight.castShadow = effectiveShadowsEnabled;

    if (
      this.environment.sunLight.shadow.mapSize.x !== effectiveShadowSize ||
      shadowStateChanged
    ) {
      this.environment.sunLight.shadow.map?.dispose();
      this.environment.sunLight.shadow.map = null;
      this.environment.sunLight.shadow.mapSize.set(
        effectiveShadowSize,
        effectiveShadowSize
      );
      this.environment.sunLight.shadow.radius = resolved.shadowRadius;
      this.renderer.shadowMap.needsUpdate = true;
    }

    const distScale =
      this.currentRenderDistance === 'short' ? 0.78 : this.currentRenderDistance === 'far' ? 1.28 : 1.0;

    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = resolved.fogNear * distScale;
      this.scene.fog.far = resolved.fogFar * distScale;
    }

    // Scale chunk streaming LOD radius cleanly with device tier, preset, and render distance setting
    const mobileScale = isMobile ? 0.78 : 1.0;
    const presetMax =
      (presetId === 'low' ? 380 : presetId === 'medium' ? 460 : presetId === 'high' ? 540 : 660) * distScale;
    const presetDetail =
      (presetId === 'low' ? 210 : presetId === 'medium' ? 280 : presetId === 'high' ? 340 : 440) * distScale;
    this.environment.chunkManager.setViewConfig({
      highDetailRadiusM: presetDetail * mobileScale,
      maxVisibleRadiusM: presetMax * mobileScale,
    });
    const curS = this.vehiclePhysics?.state;
    this.environment.chunkManager.update(curS?.x ?? VEHICLE_SPAWN.x, curS?.z ?? VEHICLE_SPAWN.z, true);

    this.textures.asphaltMap.anisotropy = resolved.anisotropy;
    this.textures.asphaltRoughnessMap.anisotropy = resolved.anisotropy;
    this.textures.asphaltBumpMap.anisotropy = resolved.anisotropy;
    this.textures.sidewalkMap.anisotropy = resolved.anisotropy;

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.envMapIntensity = resolved.envMapIntensity;
        }
      }
    });

    this.ensureFrameLoop();
  }

  private updateShadowFrustum(carX: number, carZ: number): void {
    // Keep directional sunlight shadow frustum tracking smoothly around the car
    this.environment.sunLight.target.position.set(carX, 0, carZ - 12);
    this.environment.sunLight.position.set(
      carX + _sunOffset.x,
      _sunOffset.y,
      carZ - 12 + _sunOffset.z
    );
  }

  private emitTelemetry(force = false): void {
    if (!this.callbacks.onTelemetryChange) return;
    const now = performance.now();
    if (!force && now - this.lastTelemetryPush < 85) return;

    const tel = this.vehiclePhysics.getTelemetry(this.headlightsOn);
    tel.isRefueling = this.isRefueling;
    tel.nearbyGasStation = this.nearbyGasStationName;

    const rpmBucket = Math.round(tel.rpm / 120);
    const posBucket = `${Math.round(tel.x * 0.5)},${Math.round(tel.z * 0.5)},${Math.round(tel.headingRad * 12)}`;
    const fuelBucket = Math.round(tel.fuelLevel);
    const key = `${tel.speedKmh}|${tel.gear}|${tel.forwardGearIndex}|${rpmBucket}|${tel.isBraking}|${tel.isHandbraking}|${tel.isReversing}|${tel.headlightsOn}|${fuelBucket}|${tel.engineOn}|${tel.vehicleId}|${this.isRefueling}|${posBucket}`;
    if (!force && key === this.lastTelemetryKey) return;

    this.lastTelemetryKey = key;
    this.lastTelemetryPush = now;
    this.callbacks.onTelemetryChange(tel);
  }

  private readonly resolveWorldCollision = (
    x: number,
    z: number,
    vx: number,
    vz: number,
    radius: number,
    headingRad: number
  ) => {
    const worldRes = this.collisionWorld.resolve(
      x,
      z,
      vx,
      vz,
      radius,
      headingRad,
      this.vehiclePhysics.state.y
    );
    const trafficRes = this.trafficSystem.resolvePlayerCollision(
      worldRes.x,
      worldRes.z,
      worldRes.groundY,
      worldRes.vx,
      worldRes.vz,
      radius
    );
    if (!trafficRes.collided) return worldRes;
    return {
      ...worldRes,
      x: trafficRes.x,
      z: trafficRes.z,
      vx: trafficRes.vx,
      vz: trafficRes.vz,
      collided: true,
      impactSpeedMs: Math.max(worldRes.impactSpeedMs, trafficRes.impactSpeedMs),
    };
  };

  private readonly handleResize = (): void => {
    if (this.disposed || !this.renderer || !this.cameraRig) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.cameraRig.setAspect(width / height);
    this.renderer.setSize(width, height);
    this.ensureFrameLoop();
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.loopRunning = false;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.callbacks.onContextLost?.();
  };

  private readonly handleContextRestored = (): void => {
    this.callbacks.onContextRestored?.();
    this.ensureFrameLoop();
  };

  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public readonly ensureFrameLoop = (): void => {
    if (this.disposed || this.loopRunning) return;
    this.loopRunning = true;
    this.lastTimestamp = 0;
    this.scheduleNextTick();
  };

  private scheduleNextTick(): void {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) {
      this.loopRunning = false;
      return;
    }

    const dt = this.lastTimestamp > 0 ? Math.min((now - this.lastTimestamp) / 1000, 0.05) : 0.016;
    this.lastTimestamp = now;

    if (!this.paused) {
      const input = this.inputManager.getVehicleInput();
      if (input.throttle > 0.05 || input.brake > 0.05 || Math.abs(input.steering) > 0.05) {
        this.audioEngine.unlock();
      }
      this.vehiclePhysics.step(dt, input, this.resolveWorldCollision);

      const s = this.vehiclePhysics.state;
      // Gas station refueling check
      const station = getNearbyGasStation(s.x, s.z);
      const speedKmh = Math.hypot(s.vx, s.vz) * 3.6;
      if (station && speedKmh < 12 && s.fuelLevel < 99.8) {
        this.vehiclePhysics.refuel(dt * 26); // Full tank in ~4 seconds when stopped at pump
        this.isRefueling = true;
        this.nearbyGasStationName = station.name;
      } else {
        this.isRefueling = false;
        this.nearbyGasStationName = station ? station.name : null;
      }

      this.heroCar.applyPhysicsState(s, this.headlightsOn);

      // Stamp tire skid marks under hard braking or drifting
      this.skidMarks.stampPair(
        s.x,
        s.y,
        s.z,
        s.headingRad,
        this.vehiclePhysics.profile.dimensions.rearAxleZ,
        this.vehiclePhysics.profile.dimensions.trackHalfWidth,
        s.slipRatio
      );

      this.updateShadowFrustum(s.x, s.z);
      this.environment.chunkManager.update(s.x, s.z);

      // Step intelligent AI traffic system & sync visual rigs/signals
      this.trafficSystem.update(dt, {
        x: s.x,
        y: s.y,
        z: s.z,
        vx: s.vx,
        vz: s.vz,
        headingRad: s.headingRad,
        radius: 1.25,
      });
      this.trafficRenderer.sync(this.trafficSystem.getAgents(), this.trafficSystem.getSignals());

      this.audioEngine.update({
        rpm: s.rpm,
        maxRpm: this.vehiclePhysics.profile.transmission.maxRpm,
        speedKmh,
        throttleActive: input.throttle > 0.05,
        engineRunning: s.engineOn,
        trafficActiveCount: this.trafficSystem.getStats().activeCount,
        paused: false,
      });

      _carAnchor.set(s.x, s.y + 0.65, s.z);
      this.cameraRig.syncVehiclePose(_carAnchor, s.headingRad, s.y);

      this.emitTelemetry(false);
    } else {
      this.audioEngine.update({
        rpm: 0,
        maxRpm: 7200,
        speedKmh: 0,
        throttleActive: false,
        engineRunning: false,
        trafficActiveCount: 0,
        paused: true,
      });
    }

    const s = this.vehiclePhysics.state;
    const activeInput = this.inputManager.getVehicleInput();
    const isMoving = Math.hypot(s.vx, s.vz) > 0.05 || this.inputManager.hasActiveDrivingInput();
    this.cameraRig.update({
      dt,
      vehicleState: s,
      isDriving: isMoving && !this.paused,
      throttleActive: activeInput.throttle > 0.05 && !this.paused,
    });

    this.renderer.render(this.scene, this.camera);

    const continueNext = () => {
      if (this.disposed) {
        this.loopRunning = false;
        return;
      }
      this.scheduleNextTick();
    };

    if (this.isSoftwareGl) {
      this.afterSoftwareDraw(continueNext);
    } else {
      continueNext();
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.loopRunning = false;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('orientationchange', this.handleResize);
    this.resizeObserver?.disconnect();
    this.inputManager?.detach();
    this.cameraRig?.dispose();

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.audioEngine.dispose();
    this.trafficRenderer?.dispose();
    if (this.trafficRenderer?.group) {
      disposeObject3D(this.trafficRenderer.group);
    }
    this.skidMarks?.dispose();
    this.heroCar?.dispose();
    this.environment?.disposeExtras();
    if (this.environment?.root) {
      disposeObject3D(this.environment.root);
    }
    this.textures?.dispose();
    this.envRenderTarget?.dispose();
    this.renderer?.dispose();

    if (this.renderer?.domElement?.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
