import { MERIDIAN_GT_PROFILE, type VehicleProfile } from './vehicleConfig';

export type VehicleId = 'meridian-gt' | 'apex-rs' | 'titan-suv';
export type RimStyleId = 'y_spoke' | 'five_spoke' | 'mesh';
export type HeadlightStyleId = 'xenon' | 'halogen' | 'amber';

export interface VehicleCustomization {
  paintColor: string;
  wheelColor: string;
  rimStyle: RimStyleId;
  headlightStyle: HeadlightStyleId;
}

export interface VehicleStatsDisplay {
  maxSpeed: number; // 0..100 normalized rating
  acceleration: number; // 0..100 normalized rating
  handling: number; // 0..100 normalized rating
  braking: number; // 0..100 normalized rating
}

export interface VehicleCatalogEntry {
  id: VehicleId;
  name: string;
  category: string;
  description: string;
  defaultPaint: string;
  bodyStyle: 'coupe' | 'sport' | 'suv';
  profile: VehicleProfile;
  stats: VehicleStatsDisplay;
}

export const PAINT_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Meridian Sapphire', hex: '#1e5388' },
  { label: 'Rosso Corsa', hex: '#a8242e' },
  { label: 'Glacier White', hex: '#e2e6eb' },
  { label: 'Obsidian Graphite', hex: '#282d35' },
  { label: 'British Emerald', hex: '#1f4d3b' },
  { label: 'Solar Amber', hex: '#c87f24' },
  { label: 'Titanium Silver', hex: '#8e96a0' },
  { label: 'Midnight Plum', hex: '#432752' },
] as const;

export const WHEEL_COLOR_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Machined Silver', hex: '#cbd2da' },
  { label: 'Gunmetal', hex: '#4e555e' },
  { label: 'Satin Black', hex: '#1c1f24' },
  { label: 'Brushed Bronze', hex: '#9e8259' },
  { label: 'Champagne Gold', hex: '#b59d6a' },
] as const;

export const RIM_STYLES: readonly { id: RimStyleId; label: string }[] = [
  { id: 'y_spoke', label: 'Y-Spoke' },
  { id: 'five_spoke', label: '5-Spoke' },
  { id: 'mesh', label: 'Mesh' },
] as const;

export const HEADLIGHT_STYLES: readonly {
  id: HeadlightStyleId;
  label: string;
  lensHex: number;
  emissiveHex: number;
  beamRgba: string;
}[] = [
  {
    id: 'xenon',
    label: 'Xenon Ice',
    lensHex: 0xf0f7ff,
    emissiveHex: 0xcfe8ff,
    beamRgba: '215, 238, 255',
  },
  {
    id: 'halogen',
    label: 'Warm Halogen',
    lensHex: 0xfff8ea,
    emissiveHex: 0xffe4ad,
    beamRgba: '255, 238, 194',
  },
  {
    id: 'amber',
    label: 'Amber DRL',
    lensHex: 0xffd18a,
    emissiveHex: 0xffa633,
    beamRgba: '255, 198, 118',
  },
] as const;

export const DEFAULT_CUSTOMIZATION: VehicleCustomization = {
  paintColor: '#1e5388',
  wheelColor: '#cbd2da',
  rimStyle: 'y_spoke',
  headlightStyle: 'xenon',
};

export const APEX_RS_PROFILE: VehicleProfile = {
  id: 'apex-rs',
  name: 'Apex RS',
  massKg: 1320,
  dimensions: {
    length: 4.56,
    bodyWidth: 1.88,
    totalWidth: 2.06,
    height: 1.21,
    wheelbase: 2.66,
    frontAxleZ: -1.33,
    rearAxleZ: 1.33,
    trackHalfWidth: 0.91,
    wheelRadius: 0.34,
    tireWidthFront: 0.265,
    tireWidthRear: 0.305,
    groundClearance: 0.13,
  },
  transmission: {
    gearRatios: [3.55, 2.32, 1.66, 1.26, 1.0, 0.82],
    reverseRatio: 3.15,
    finalDrive: 3.73,
    idleRpm: 920,
    maxRpm: 8200,
    upshiftRpm: 7450,
    downshiftRpm: 3000,
    shiftDurationSeconds: 0.11,
  },
  handling: {
    maxSpeedKmh: 268,
    maxReverseSpeedKmh: 52,
    enginePeakForceN: 12600,
    brakeForceN: 22500,
    handbrakeForceN: 14500,
    rollingResistanceCoeff: 0.014,
    aeroDragCoeff: 0.38,
    maxSteerAngleLowSpeedRad: 0.58,
    maxSteerAngleHighSpeedRad: 0.23,
    steerSpeedThresholdMs: 40,
    steerRateRadPerSec: 3.4,
    steerReturnRateRadPerSec: 5.0,
    frontLateralGrip: 13.0,
    rearLateralGrip: 12.1,
    rearHandbrakeGripMultiplier: 0.22,
    corneringYawDamping: 5.8,
    suspensionPitchStiffness: 46,
    suspensionRollStiffness: 52,
    suspensionHeaveStiffness: 62,
    suspensionDamping: 7.4,
    maxPitchRad: 0.026,
    maxRollRad: 0.032,
    maxHeaveM: 0.05,
  },
};

export const TITAN_SUV_PROFILE: VehicleProfile = {
  id: 'titan-suv',
  name: 'Titan SUV',
  massKg: 2180,
  dimensions: {
    length: 4.86,
    bodyWidth: 1.98,
    totalWidth: 2.16,
    height: 1.72,
    wheelbase: 2.94,
    frontAxleZ: -1.47,
    rearAxleZ: 1.47,
    trackHalfWidth: 0.94,
    wheelRadius: 0.42,
    tireWidthFront: 0.285,
    tireWidthRear: 0.285,
    groundClearance: 0.25,
  },
  transmission: {
    gearRatios: [3.68, 2.34, 1.58, 1.18, 0.92, 0.72],
    reverseRatio: 3.25,
    finalDrive: 3.62,
    idleRpm: 720,
    maxRpm: 6200,
    upshiftRpm: 5400,
    downshiftRpm: 2100,
    shiftDurationSeconds: 0.2,
  },
  handling: {
    maxSpeedKmh: 192,
    maxReverseSpeedKmh: 42,
    enginePeakForceN: 12400,
    brakeForceN: 21000,
    handbrakeForceN: 16500,
    rollingResistanceCoeff: 0.019,
    aeroDragCoeff: 0.62,
    maxSteerAngleLowSpeedRad: 0.54,
    maxSteerAngleHighSpeedRad: 0.19,
    steerSpeedThresholdMs: 32,
    steerRateRadPerSec: 2.45,
    steerReturnRateRadPerSec: 3.8,
    frontLateralGrip: 9.8,
    rearLateralGrip: 9.6,
    rearHandbrakeGripMultiplier: 0.34,
    corneringYawDamping: 4.8,
    suspensionPitchStiffness: 26,
    suspensionRollStiffness: 29,
    suspensionHeaveStiffness: 38,
    suspensionDamping: 5.5,
    maxPitchRad: 0.045,
    maxRollRad: 0.062,
    maxHeaveM: 0.095,
  },
};

export const VEHICLE_CATALOG: readonly VehicleCatalogEntry[] = [
  {
    id: 'meridian-gt',
    name: 'Meridian GT',
    category: 'Grand Tourer',
    description: 'Balanced twin-turbo fastback coupe built for effortless cruising and crisp canyon turns.',
    defaultPaint: '#1e5388',
    bodyStyle: 'coupe',
    profile: MERIDIAN_GT_PROFILE,
    stats: { maxSpeed: 82, acceleration: 78, handling: 82, braking: 82 },
  },
  {
    id: 'apex-rs',
    name: 'Apex RS',
    category: 'Track Sports',
    description: 'Wide-body lightweight coupe with razor steering, high-rev gearing, and rear aero wing.',
    defaultPaint: '#a8242e',
    bodyStyle: 'sport',
    profile: APEX_RS_PROFILE,
    stats: { maxSpeed: 98, acceleration: 96, handling: 96, braking: 95 },
  },
  {
    id: 'titan-suv',
    name: 'Titan SUV',
    category: 'Utility AWD',
    description: 'Commanding high-clearance SUV with plush suspension, tall tires, and confident torque.',
    defaultPaint: '#1f4d3b',
    bodyStyle: 'suv',
    profile: TITAN_SUV_PROFILE,
    stats: { maxSpeed: 68, acceleration: 66, handling: 68, braking: 72 },
  },
] as const;

export function getVehicleEntry(id: string): VehicleCatalogEntry {
  return VEHICLE_CATALOG.find((v) => v.id === id) ?? VEHICLE_CATALOG[0];
}

export function normalizeCustomization(raw: Partial<VehicleCustomization> | null | undefined): VehicleCustomization {
  const validHex = (val: unknown, fallback: string) =>
    typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
  const validRim: RimStyleId =
    raw?.rimStyle === 'y_spoke' || raw?.rimStyle === 'five_spoke' || raw?.rimStyle === 'mesh'
      ? raw.rimStyle
      : DEFAULT_CUSTOMIZATION.rimStyle;
  const validHeadlight: HeadlightStyleId =
    raw?.headlightStyle === 'xenon' || raw?.headlightStyle === 'halogen' || raw?.headlightStyle === 'amber'
      ? raw.headlightStyle
      : DEFAULT_CUSTOMIZATION.headlightStyle;

  return {
    paintColor: validHex(raw?.paintColor, DEFAULT_CUSTOMIZATION.paintColor),
    wheelColor: validHex(raw?.wheelColor, DEFAULT_CUSTOMIZATION.wheelColor),
    rimStyle: validRim,
    headlightStyle: validHeadlight,
  };
}
