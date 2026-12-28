export type TrafficDensity = 'off' | 'low' | 'medium' | 'high';

export const TRAFFIC_DENSITY_ORDER: readonly TrafficDensity[] = ['off', 'low', 'medium', 'high'];

export interface TrafficDensityConfig {
  id: TrafficDensity;
  label: string;
  desktopMaxVehicles: number;
  mobileMaxVehicles: number;
}

export const TRAFFIC_DENSITY_PRESETS: Record<TrafficDensity, TrafficDensityConfig> = {
  off: { id: 'off', label: 'Off', desktopMaxVehicles: 0, mobileMaxVehicles: 0 },
  low: { id: 'low', label: 'Low', desktopMaxVehicles: 12, mobileMaxVehicles: 7 },
  medium: { id: 'medium', label: 'Medium', desktopMaxVehicles: 22, mobileMaxVehicles: 13 },
  high: { id: 'high', label: 'High', desktopMaxVehicles: 36, mobileMaxVehicles: 20 },
};

export type VehicleCategory =
  | 'sedan'
  | 'suv'
  | 'hatchback'
  | 'sports'
  | 'van'
  | 'delivery'
  | 'bus'
  | 'truck';

export interface TrafficVehicleSpec {
  category: VehicleCategory;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelBase: number;
  trackHalfWidth: number;
  maxSpeedMs: number;
  accelMs2: number;
  comfortBrakeMs2: number;
  maxBrakeMs2: number;
  minFollowGapM: number;
  headwaySec: number;
  palette: readonly number[];
  spawnWeight: number;
}

export type SignalColor = 'green' | 'yellow' | 'red';

export interface TrafficSignalState {
  id: string;
  x: number;
  z: number;
  cycleSec: number;
  nsGreenSec: number;
  ewGreenSec: number;
  yellowSec: number;
  allRedSec: number;
  phaseOffsetSec: number;
  nsColor: SignalColor;
  ewColor: SignalColor;
  pedestrianNsWalk: boolean;
  pedestrianEwWalk: boolean;
  hasCrosswalk: boolean;
}

export interface LaneEdge {
  id: string;
  roadId: string;
  axis: 'x' | 'z';
  /** Travel direction along the axis: +1 moves toward +X/+Z, -1 moves toward -X/-Z */
  dir: 1 | -1;
  /** Fixed perpendicular coordinate (centerZ for axis='x', centerX for axis='z') */
  fixedCoord: number;
  /** Coordinate along travel axis where this directed edge begins */
  startCoord: number;
  /** Coordinate along travel axis where this directed edge ends */
  endCoord: number;
  /** Travel length in meters (always > 0) */
  length: number;
  speedLimitMs: number;
  elevationY: number;
  startElevY: number;
  endElevY: number;
  isHighway: boolean;
  laneIndex: number;
  /** Connected outgoing directed edge IDs */
  nextEdgeIds: string[];
  /** Optional signal controlling exit of this edge */
  exitSignalId: string | null;
}

export interface TrafficLane {
  id: string;
  directionZ: 1 | -1;
  centerX: number;
  speedLimitMs: number;
}

export interface TurnArcState {
  targetEdgeId: string;
  targetStartOffset: number;
  p0x: number;
  p0z: number;
  p0y: number;
  p1x: number;
  p1z: number;
  p1y: number;
  p2x: number;
  p2z: number;
  p2y: number;
  length: number;
  progressM: number;
}

export interface TrafficAgentState {
  id: number;
  active: boolean;
  category: VehicleCategory;
  colorHex: number;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelBase: number;
  trackHalfWidth: number;
  edgeId: string;
  /** Distance traveled along current edge from 0..edge.length */
  edgeDistM: number;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  pitchRad: number;
  speedMs: number;
  targetSpeedMs: number;
  desiredSpeedFactor: number;
  steerAngleRad: number;
  wheelSpinRad: number;
  isBraking: boolean;
  waitingForSignal: boolean;
  waitingForVehicle: boolean;
  waitingForPedestrian: boolean;
  stuckTimerSec: number;
  turnArc: TurnArcState | null;
  activeSignalId: string | null;
  lastUpdateAccum: number;
  updateTier: 0 | 1 | 2;
}

export interface PlayerTrafficView {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  headingRad: number;
  radius: number;
}
