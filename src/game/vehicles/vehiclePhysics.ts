import { clamp, lerp } from '../../utils/math';
import type { VehicleInputState } from '../controls/types';
import type { VehicleProfile } from './vehicleConfig';

export type TransmissionGear = 'P' | 'R' | 'N' | 'D';

export interface WorldCollisionResult {
  x: number;
  z: number;
  vx: number;
  vz: number;
  collided: boolean;
  impactSpeedMs: number;
  groundY: number;
  onSidewalk: boolean;
}

export type CollisionResolver = (
  x: number,
  z: number,
  vx: number,
  vz: number,
  vehicleRadius: number,
  headingRad: number
) => WorldCollisionResult;

export interface VehicleTelemetry {
  speedKmh: number;
  signedSpeedMs: number;
  rpm: number;
  maxRpm: number;
  gear: TransmissionGear;
  forwardGearIndex: number; // 1..6 when in D
  isBraking: boolean;
  isReversing: boolean;
  isHandbraking: boolean;
  isDrifting: boolean;
  headlightsOn: boolean;
  fuelLevel: number; // 0..100
  engineOn: boolean;
  vehicleId: string;
  vehicleName: string;
  x: number;
  z: number;
  headingRad: number;
  isRefueling?: boolean;
  nearbyGasStation?: string | null;
}

export interface VehiclePhysicsState {
  // World pose (headingRad = 0 faces -Z; positive heading turns left / CCW from top)
  x: number;
  y: number;
  z: number;
  headingRad: number;

  // World linear velocity (m/s)
  vx: number;
  vz: number;
  yawRateRad: number;

  // Local velocity cache
  forwardSpeedMs: number;
  lateralSpeedMs: number;

  // Steering & wheel animation
  steerAngleRad: number;
  wheelSpinRad: number; // negative rotation.x moves top forward along -Z

  // Secondary suspension & weight transfer state
  pitchRad: number;
  pitchVel: number;
  rollRad: number;
  rollVel: number;
  heaveM: number;
  heaveVel: number;
  prevGroundY: number;

  // Drivetrain
  gear: TransmissionGear;
  forwardGearIndex: number;
  rpm: number;
  shiftTimer: number;

  // Visual / audio flags
  isBraking: boolean;
  isReversing: boolean;
  isHandbraking: boolean;
  isDrifting: boolean;
  brakeIntensity: number; // 0..1
  slipRatio: number; // 0..1 for skid marks
  lastImpactSpeedMs: number;

  // Engine & Fuel system
  fuelLevel: number; // 0..100%
  engineOn: boolean;
}

const GRAVITY = 9.81;

/**
 * Pure, framework-free, frame-rate independent vehicle physics simulation.
 * Models mass, engine torque across automatic gears, drag, rolling resistance,
 * speed-sensitive steering, lateral tire slip/drift under handbrake, 4-wheel spin,
 * and 2nd-order spring-damper suspension (squat, dive, roll, curb heave).
 */
export class VehiclePhysics {
  public profile: VehicleProfile;
  public readonly state: VehiclePhysicsState;
  private readonly spawn: { x: number; y: number; z: number; headingRad: number };
  private steeringSensitivity = 1.0;

  constructor(
    profile: VehicleProfile,
    spawn: { x: number; y: number; z: number; headingRad: number }
  ) {
    this.profile = profile;
    this.spawn = { ...spawn };
    this.state = this.createInitialState();
  }

  public setProfile(profile: VehicleProfile, keepPose = true): void {
    this.profile = profile;
    if (!keepPose) {
      this.reset();
      return;
    }
    this.state.rpm = this.state.engineOn ? Math.max(this.profile.transmission.idleRpm, this.state.rpm) : 0;
    this.state.forwardGearIndex = Math.min(this.state.forwardGearIndex, this.profile.transmission.gearRatios.length);
  }

  public setSteeringSensitivity(sensitivity: number): void {
    this.steeringSensitivity = clamp(sensitivity, 0.6, 1.5);
  }

  public refuel(amount = 100): void {
    this.state.fuelLevel = clamp(this.state.fuelLevel + amount, 0, 100);
    if (this.state.fuelLevel > 0.2) {
      this.state.engineOn = true;
    }
  }

  public setFuelLevel(level: number): void {
    this.state.fuelLevel = clamp(level, 0, 100);
    this.state.engineOn = this.state.fuelLevel > 0;
  }

  private createInitialState(): VehiclePhysicsState {
    return {
      x: this.spawn.x,
      y: this.spawn.y,
      z: this.spawn.z,
      headingRad: this.spawn.headingRad,
      vx: 0,
      vz: 0,
      yawRateRad: 0,
      forwardSpeedMs: 0,
      lateralSpeedMs: 0,
      steerAngleRad: 0,
      wheelSpinRad: 0,
      pitchRad: 0,
      pitchVel: 0,
      rollRad: 0,
      rollVel: 0,
      heaveM: 0,
      heaveVel: 0,
      prevGroundY: this.spawn.y,
      gear: 'P',
      forwardGearIndex: 1,
      rpm: this.profile.transmission.idleRpm,
      shiftTimer: 0,
      isBraking: false,
      isReversing: false,
      isHandbraking: false,
      isDrifting: false,
      brakeIntensity: 0,
      slipRatio: 0,
      lastImpactSpeedMs: 0,
      fuelLevel: 100,
      engineOn: true,
    };
  }

  public reset(): void {
    Object.assign(this.state, this.createInitialState());
  }

  public getTelemetry(headlightsOn: boolean): VehicleTelemetry {
    const absSpeedMs = Math.hypot(this.state.vx, this.state.vz);
    return {
      speedKmh: Math.round(absSpeedMs * 3.6),
      signedSpeedMs: this.state.forwardSpeedMs,
      rpm: Math.round(this.state.rpm),
      maxRpm: this.profile.transmission.maxRpm,
      gear: this.state.gear,
      forwardGearIndex: this.state.forwardGearIndex,
      isBraking: this.state.isBraking,
      isReversing: this.state.isReversing,
      isHandbraking: this.state.isHandbraking,
      isDrifting: this.state.isDrifting,
      headlightsOn,
      fuelLevel: Math.round(this.state.fuelLevel * 10) / 10,
      engineOn: this.state.engineOn,
      vehicleId: this.profile.id,
      vehicleName: this.profile.name,
      x: Math.round(this.state.x * 10) / 10,
      z: Math.round(this.state.z * 10) / 10,
      headingRad: this.state.headingRad,
    };
  }

  public step(rawDt: number, input: VehicleInputState, collide?: CollisionResolver): void {
    const dt = clamp(rawDt, 0, 0.05);
    if (dt <= 0) return;

    const s = this.state;
    const { massKg, dimensions, handling, transmission } = this.profile;

    const throttle = clamp(input.throttle, 0, 1);
    const brakeOrReverse = clamp(input.brake, 0, 1);
    const steerInput = clamp(input.steering * this.steeringSensitivity, -1, 1); // -1 = left, +1 = right
    const handbrake = Boolean(input.handbrake);

    // Fuel consumption proportional to idle + throttle/RPM load (realistic & noticeable over drives)
    const activeFuelLoad = this.state.engineOn
      ? 0.014 + (throttle + (s.gear === 'R' ? brakeOrReverse : 0)) * 0.24 + (s.rpm / Math.max(1, transmission.maxRpm)) * 0.08
      : 0;
    if (s.fuelLevel > 0) {
      s.fuelLevel = Math.max(0, s.fuelLevel - activeFuelLoad * dt);
      if (s.fuelLevel <= 0) {
        s.engineOn = false;
      }
    } else {
      s.engineOn = false;
    }

    const effectiveThrottle = s.engineOn ? throttle : 0;

    // Local basis vectors: forward = (-sin(h), -cos(h)), right = (cos(h), -sin(h))
    const sinH = Math.sin(s.headingRad);
    const cosH = Math.cos(s.headingRad);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;

    // Decompose world velocity into local forward / lateral components
    let vFwd = s.vx * fwdX + s.vz * fwdZ;
    let vLat = s.vx * rightX + s.vz * rightZ;
    const speedMs = Math.abs(vFwd);

    // --- 1. Speed-Dependent Steering ---
    const speedFactor = clamp(speedMs / handling.steerSpeedThresholdMs, 0, 1);
    const maxSteerAngle = lerp(
      handling.maxSteerAngleLowSpeedRad,
      handling.maxSteerAngleHighSpeedRad,
      speedFactor * speedFactor
    );
    // Negative steerInput = left turn = positive heading/wheel angle around +Y
    const targetSteer = -steerInput * maxSteerAngle;
    const steerRate =
      Math.abs(targetSteer) > Math.abs(s.steerAngleRad)
        ? handling.steerRateRadPerSec
        : handling.steerReturnRateRadPerSec;
    const steerDelta = clamp(targetSteer - s.steerAngleRad, -steerRate * dt, steerRate * dt);
    s.steerAngleRad += steerDelta;

    // --- 2. Automatic Transmission Logic (P / R / N / D) ---
    let driveForceN = 0;
    let brakeForceAppliedN = 0;
    let isBrakingNow = false;
    let isReversingNow = false;

    const maxFwdMs = handling.maxSpeedKmh / 3.6;
    const maxRevMs = handling.maxReverseSpeedKmh / 3.6;

    if (effectiveThrottle > 0.02 && brakeOrReverse <= 0.02) {
      if (vFwd < -0.6) {
        // Pressing gas while rolling backwards acts as braking first
        brakeForceAppliedN = handling.brakeForceN * effectiveThrottle;
        isBrakingNow = true;
      } else {
        s.gear = 'D';
        const torqueMult = s.shiftTimer > 0 ? 0.35 : 1.0;
        const speedNorm = clamp(vFwd / maxFwdMs, 0, 1);
        // Stronger launch pull tapering gracefully near top speed
        const gearMultiplier = 1.0 - 0.14 * (s.forwardGearIndex - 1);
        driveForceN =
          handling.enginePeakForceN *
          effectiveThrottle *
          torqueMult *
          clamp(gearMultiplier, 0.42, 1.0) *
          (1.0 - 0.55 * speedNorm * speedNorm);
      }
    } else if (brakeOrReverse > 0.02) {
      if (vFwd > 0.45) {
        // Braking while moving forward
        brakeForceAppliedN = handling.brakeForceN * brakeOrReverse;
        isBrakingNow = true;
      } else if (s.engineOn) {
        // Stopped or already rolling backwards -> engage Reverse
        s.gear = 'R';
        isReversingNow = true;
        const revNorm = clamp(Math.abs(vFwd) / maxRevMs, 0, 1);
        driveForceN = -handling.enginePeakForceN * 0.62 * brakeOrReverse * (1.0 - revNorm * 0.85);
      } else {
        brakeForceAppliedN = handling.brakeForceN * brakeOrReverse;
        isBrakingNow = true;
      }
    } else if (speedMs < 0.18 && !handbrake) {
      if (s.gear === 'R' || s.gear === 'D') {
        s.gear = 'N';
      }
    }

    if (handbrake) {
      brakeForceAppliedN += handling.handbrakeForceN;
      isBrakingNow = true;
    }

    if (s.gear === 'N' && speedMs < 0.1 && effectiveThrottle <= 0.01 && brakeOrReverse <= 0.01) {
      s.gear = 'P';
    }

    // --- 3. Longitudinal Forces: Engine, Brake, Rolling Resistance, Aero Drag ---
    const dragForceN = handling.aeroDragCoeff * vFwd * Math.abs(vFwd);
    const rollingForceN =
      speedMs > 0.02 ? handling.rollingResistanceCoeff * massKg * GRAVITY * Math.sign(vFwd) : 0;

    let netLongForceN = driveForceN - dragForceN - rollingForceN;
    if (brakeForceAppliedN > 0 && speedMs > 0.01) {
      const sign = Math.sign(vFwd);
      const maxStopForce = (Math.abs(vFwd) * massKg) / dt;
      netLongForceN -= sign * Math.min(brakeForceAppliedN, maxStopForce);
    }

    const longAccelMs2 = netLongForceN / massKg;
    const prevVFwd = vFwd;
    vFwd += longAccelMs2 * dt;

    // Gentle dead-stop damping so the car rests cleanly at 0.00 km/h without micro-drift
    if (
      throttle <= 0.01 &&
      brakeOrReverse <= 0.01 &&
      Math.abs(vFwd) < 0.14
    ) {
      vFwd = 0;
    }
    if (handbrake && Math.abs(vFwd) < 0.22 && throttle <= 0.01 && brakeOrReverse <= 0.01) {
      vFwd = 0;
    }
    // Prevent braking from accidentally kicking forward velocity negative in one step
    if (isBrakingNow && prevVFwd > 0 && vFwd < 0 && throttle > 0.01) {
      vFwd = 0;
    }
    vFwd = clamp(vFwd, -maxRevMs, maxFwdMs);

    // --- 4. Lateral Tire Grip & Handbrake Drift Yaw Dynamics ---
    const prevVLat = vLat;
    const effectiveRearGrip = handbrake
      ? handling.rearLateralGrip * handling.rearHandbrakeGripMultiplier
      : handling.rearLateralGrip;
    const combinedLatGrip = (handling.frontLateralGrip + effectiveRearGrip) * 0.5;

    // Bicycle turning kinematics blended with slip-angle drift feel
    const wheelBase = dimensions.wheelbase;
    const activeSpeed = Math.hypot(vFwd, vLat);
    if (activeSpeed > 0.15) {
      // Desired steady-state yaw rate from front steering angle (reverses naturally when reversing!)
      const turnRadiusFactor = Math.tan(s.steerAngleRad) / wheelBase;
      const baseYawRate = vFwd * turnRadiusFactor;

      // Under handbrake at speed, amplify tail rotation for responsive controlled drifting
      const driftBoost = handbrake && Math.abs(vFwd) > 4.0 ? 1.52 : 1.0;
      const targetYaw = baseYawRate * driftBoost;
      const yawFollow = handbrake ? 5.6 : 10.5;
      s.yawRateRad = lerp(s.yawRateRad, targetYaw, 1 - Math.exp(-yawFollow * dt));

      // Gentle lateral kick during steering so chassis exhibits authentic tire slip
      if (handbrake && Math.abs(s.steerAngleRad) > 0.03 && Math.abs(vFwd) > 4.0) {
        vLat += -Math.sign(s.steerAngleRad) * Math.min(Math.abs(vFwd) * 0.22, 4.2) * dt;
      }
    } else {
      s.yawRateRad *= Math.exp(-12 * dt);
    }

    // Damp lateral sliding velocity according to tire lateral friction
    vLat *= Math.exp(-combinedLatGrip * dt);
    if (Math.abs(vLat) < 0.02 && activeSpeed < 0.2) {
      vLat = 0;
    }

    // Subtle steering self-alignment / yaw update
    s.headingRad += s.yawRateRad * dt;

    // Reproject updated local velocity back into world coordinates using NEW heading
    const newSin = Math.sin(s.headingRad);
    const newCos = Math.cos(s.headingRad);
    const newFwdX = -newSin;
    const newFwdZ = -newCos;
    const newRightX = newCos;
    const newRightZ = -newSin;

    s.vx = vFwd * newFwdX + vLat * newRightX;
    s.vz = vFwd * newFwdZ + vLat * newRightZ;

    // Integrate position
    const nextX = s.x + s.vx * dt;
    const nextZ = s.z + s.vz * dt;

    // --- 5. World & Obstacle Collision Resolution ---
    const collisionRadius = dimensions.bodyWidth * 0.54;
    let groundY = 0;
    s.lastImpactSpeedMs = 0;

    if (collide) {
      const res = collide(nextX, nextZ, s.vx, s.vz, collisionRadius, s.headingRad);
      s.x = res.x;
      s.z = res.z;
      s.vx = res.vx;
      s.vz = res.vz;
      groundY = res.groundY;
      s.lastImpactSpeedMs = res.impactSpeedMs;

      if (res.collided) {
        // Re-sync local velocities after bounce/slide
        vFwd = s.vx * newFwdX + s.vz * newFwdZ;
        vLat = s.vx * newRightX + s.vz * newRightZ;
        s.yawRateRad *= 0.45;
      }
    } else {
      s.x = nextX;
      s.z = nextZ;
    }

    // Vertical curb height smoothing + suspension bump impulse
    const groundDelta = groundY - s.prevGroundY;
    if (Math.abs(groundDelta) > 0.015) {
      s.heaveVel -= clamp(groundDelta * 8.5, -1.6, 1.6);
    }
    s.prevGroundY = groundY;
    s.y = lerp(s.y, groundY, 1 - Math.exp(-16 * dt));

    s.forwardSpeedMs = vFwd;
    s.lateralSpeedMs = vLat;

    // --- 6. Wheel Spin & Drift Slip Metrics ---
    // Negative rotation.x spins top of tire forward toward -Z
    s.wheelSpinRad -= (vFwd * dt) / dimensions.wheelRadius;

    const lateralRatio = clamp(Math.abs(vLat) / Math.max(Math.abs(vFwd), 2.5), 0, 1);
    const isHardBraking = isBrakingNow && Math.abs(vFwd) > 7.5 && (brakeOrReverse > 0.85 || handbrake);
    const isDriftingNow = Math.abs(vFwd) > 4.2 && (lateralRatio > 0.2 || (handbrake && Math.abs(vLat) > 0.8));

    s.isBraking = isBrakingNow;
    s.isReversing = isReversingNow || (s.gear === 'R' && vFwd < -0.1);
    s.isHandbraking = handbrake;
    s.isDrifting = isDriftingNow;
    s.brakeIntensity = isBrakingNow ? clamp(Math.max(brakeOrReverse, handbrake ? 1 : 0), 0, 1) : 0;
    s.slipRatio = isDriftingNow ? clamp(lateralRatio * 1.4, 0.35, 1) : isHardBraking ? 0.72 : 0;

    // --- 7. Automatic Gear Shifting & RPM Simulation ---
    if (s.shiftTimer > 0) s.shiftTimer = Math.max(0, s.shiftTimer - dt);

    const wheelRpm = (Math.abs(vFwd) / (2 * Math.PI * dimensions.wheelRadius)) * 60;
    if (!s.engineOn) {
      s.rpm = lerp(s.rpm, 0, 1 - Math.exp(-5 * dt));
    } else if (s.gear === 'D') {
      const ratio = transmission.gearRatios[s.forwardGearIndex - 1];
      const rawRpm = wheelRpm * ratio * transmission.finalDrive;
      const targetRpm = clamp(
        Math.max(transmission.idleRpm + effectiveThrottle * 1100, rawRpm),
        transmission.idleRpm,
        transmission.maxRpm
      );
      s.rpm = lerp(s.rpm, targetRpm, 1 - Math.exp(-10 * dt));

      if (s.shiftTimer <= 0) {
        if (s.rpm >= transmission.upshiftRpm && s.forwardGearIndex < transmission.gearRatios.length) {
          s.forwardGearIndex++;
          s.shiftTimer = transmission.shiftDurationSeconds;
        } else if (s.rpm <= transmission.downshiftRpm && s.forwardGearIndex > 1) {
          s.forwardGearIndex--;
          s.shiftTimer = transmission.shiftDurationSeconds * 0.85;
        }
      }
    } else if (s.gear === 'R') {
      const rawRpm = wheelRpm * transmission.reverseRatio * transmission.finalDrive;
      const targetRpm = clamp(
        Math.max(transmission.idleRpm + brakeOrReverse * 1200, rawRpm),
        transmission.idleRpm,
        transmission.maxRpm * 0.82
      );
      s.rpm = lerp(s.rpm, targetRpm, 1 - Math.exp(-10 * dt));
      s.forwardGearIndex = 1;
    } else {
      s.forwardGearIndex = 1;
      s.rpm = lerp(s.rpm, transmission.idleRpm, 1 - Math.exp(-8 * dt));
    }

    // --- 8. Secondary Spring-Damper Body Motion (Squat, Dive, Roll, Heave) ---
    const latAccelMs2 = (vLat - prevVLat) / dt + s.yawRateRad * vFwd;

    // Acceleration squats nose UP (+pitchRad around +X); braking dives nose DOWN (-pitchRad)
    const targetPitch = clamp(longAccelMs2 * 0.0042, -handling.maxPitchRad, handling.maxPitchRad);
    // Turning left (+yawRate) shifts weight outward right -> rolls right side down (-rollRad around Z? check: +Z is rear, +X right -> positive rotZ raises +X, negative rotZ lowers +X)
    const targetRoll = clamp(-latAccelMs2 * 0.0044, -handling.maxRollRad, handling.maxRollRad);

    const pitchForce = (targetPitch - s.pitchRad) * handling.suspensionPitchStiffness - s.pitchVel * handling.suspensionDamping;
    s.pitchVel += pitchForce * dt;
    s.pitchRad = clamp(s.pitchRad + s.pitchVel * dt, -handling.maxPitchRad * 1.4, handling.maxPitchRad * 1.4);

    const rollForce = (targetRoll - s.rollRad) * handling.suspensionRollStiffness - s.rollVel * handling.suspensionDamping;
    s.rollVel += rollForce * dt;
    s.rollRad = clamp(s.rollRad + s.rollVel * dt, -handling.maxRollRad * 1.4, handling.maxRollRad * 1.4);

    const heaveForce = -s.heaveM * handling.suspensionHeaveStiffness - s.heaveVel * handling.suspensionDamping;
    s.heaveVel += heaveForce * dt;
    s.heaveM = clamp(s.heaveM + s.heaveVel * dt, -handling.maxHeaveM, handling.maxHeaveM);
  }
}
