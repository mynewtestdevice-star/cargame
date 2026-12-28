export interface VehicleDimensions {
  length: number;
  bodyWidth: number;
  totalWidth: number;
  height: number;
  wheelbase: number;
  frontAxleZ: number;
  rearAxleZ: number;
  trackHalfWidth: number;
  wheelRadius: number;
  tireWidthFront: number;
  tireWidthRear: number;
  groundClearance: number;
}

/**
 * Realistic grand-tourer coupe proportions in meters.
 * Local -Z is front, +Z is rear, Y=0 is road contact surface.
 */
export const MERIDIAN_GT_SPECS: VehicleDimensions = {
  length: 4.62,
  bodyWidth: 1.78,
  totalWidth: 1.98,
  height: 1.29,
  wheelbase: 2.76,
  frontAxleZ: -1.38,
  rearAxleZ: 1.38,
  trackHalfWidth: 0.87,
  wheelRadius: 0.345,
  tireWidthFront: 0.245,
  tireWidthRear: 0.275,
  groundClearance: 0.165,
};
