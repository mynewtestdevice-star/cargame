import { MERIDIAN_GT_SPECS, type VehicleDimensions } from './vehicleSpecs';

export interface VehicleTransmissionConfig {
  gearRatios: readonly number[]; // Forward gears (1..N)
  reverseRatio: number;
  finalDrive: number;
  idleRpm: number;
  maxRpm: number;
  upshiftRpm: number;
  downshiftRpm: number;
  shiftDurationSeconds: number;
}

export interface VehicleHandlingConfig {
  maxSpeedKmh: number;
  maxReverseSpeedKmh: number;
  enginePeakForceN: number;
  brakeForceN: number;
  handbrakeForceN: number;
  rollingResistanceCoeff: number;
  aeroDragCoeff: number; // Combined 0.5 * rho * Cd * A
  maxSteerAngleLowSpeedRad: number;
  maxSteerAngleHighSpeedRad: number;
  steerSpeedThresholdMs: number;
  steerRateRadPerSec: number;
  steerReturnRateRadPerSec: number;
  frontLateralGrip: number;
  rearLateralGrip: number;
  rearHandbrakeGripMultiplier: number;
  corneringYawDamping: number;
  suspensionPitchStiffness: number;
  suspensionRollStiffness: number;
  suspensionHeaveStiffness: number;
  suspensionDamping: number;
  maxPitchRad: number;
  maxRollRad: number;
  maxHeaveM: number;
}

export interface VehicleProfile {
  id: string;
  name: string;
  massKg: number;
  dimensions: VehicleDimensions;
  transmission: VehicleTransmissionConfig;
  handling: VehicleHandlingConfig;
}

/**
 * Default drivable grand-tourer profile for Phase 2.
 * Structured so future vehicles (sedans, SUVs, hypercars) can drop in directly.
 */
export const MERIDIAN_GT_PROFILE: VehicleProfile = {
  id: 'meridian-gt',
  name: 'Meridian GT',
  massKg: 1540,
  dimensions: MERIDIAN_GT_SPECS,
  transmission: {
    gearRatios: [3.42, 2.18, 1.52, 1.15, 0.91, 0.74],
    reverseRatio: 3.1,
    finalDrive: 3.55,
    idleRpm: 820,
    maxRpm: 7200,
    upshiftRpm: 6250,
    downshiftRpm: 2550,
    shiftDurationSeconds: 0.16,
  },
  handling: {
    maxSpeedKmh: 220,
    maxReverseSpeedKmh: 48,
    enginePeakForceN: 10800,
    brakeForceN: 19500,
    handbrakeForceN: 13500,
    rollingResistanceCoeff: 0.015,
    aeroDragCoeff: 0.42,
    maxSteerAngleLowSpeedRad: 0.56, // ~32 deg
    maxSteerAngleHighSpeedRad: 0.21, // ~12 deg
    steerSpeedThresholdMs: 36, // ~130 km/h
    steerRateRadPerSec: 2.9,
    steerReturnRateRadPerSec: 4.4,
    frontLateralGrip: 11.2,
    rearLateralGrip: 10.6,
    rearHandbrakeGripMultiplier: 0.24,
    corneringYawDamping: 5.2,
    suspensionPitchStiffness: 34,
    suspensionRollStiffness: 38,
    suspensionHeaveStiffness: 48,
    suspensionDamping: 6.2,
    maxPitchRad: 0.036,
    maxRollRad: 0.048,
    maxHeaveM: 0.065,
  },
};
