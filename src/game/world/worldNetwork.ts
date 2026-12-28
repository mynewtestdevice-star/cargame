import { clamp } from '../../utils/math';
import { ROAD_CONFIG } from './roadLayout';

export type DistrictId =
  | 'downtown'
  | 'residential'
  | 'highway'
  | 'industrial'
  | 'park'
  | 'countryside';

export interface DistrictDefinition {
  id: DistrictId;
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  center: { x: number; z: number };
  accentColor: string;
}

export type RoadKind =
  | 'two_lane'
  | 'four_lane'
  | 'six_lane'
  | 'highway'
  | 'one_way'
  | 'bridge'
  | 'tunnel'
  | 'ramp';

export interface RoadSegmentDef {
  id: string;
  districtId: DistrictId;
  kind: RoadKind;
  // Axis-aligned segments simplify collision, markings, and chunking cleanly
  axis: 'x' | 'z';
  centerX: number;
  centerZ: number;
  length: number;
  width: number;
  elevationY: number;
  // Optional ramp endpoints for smooth elevation changes (only used for kind === 'ramp' or flyover)
  startElevY?: number;
  endElevY?: number;
  hasSidewalks: boolean;
  hasDivider: boolean;
  oneWayDir?: 1 | -1;
}

export interface RoundaboutDef {
  id: string;
  x: number;
  z: number;
  innerRadius: number;
  outerRadius: number;
  districtId: DistrictId;
}

export interface WaterBodyDef {
  id: string;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  surfaceY: number;
}

export interface GpsNode {
  id: string;
  x: number;
  z: number;
  districtId: DistrictId;
  neighbors: string[];
}

export const OPEN_WORLD_BOUNDS = {
  minX: -540,
  maxX: 540,
  minZ: -500,
  maxZ: 500,
} as const;

export const CHUNK_SIZE = 160;

export const DISTRICTS: readonly DistrictDefinition[] = [
  {
    id: 'downtown',
    name: 'Downtown City',
    bounds: { minX: -175, maxX: 175, minZ: -290, maxZ: 165 },
    center: { x: 0, z: -60 },
    accentColor: '#3b82c4',
  },
  {
    id: 'residential',
    name: 'Westgate Residential',
    bounds: { minX: -520, maxX: -175, minZ: -290, maxZ: 165 },
    center: { x: -330, z: -50 },
    accentColor: '#7cb369',
  },
  {
    id: 'park',
    name: 'Meridian Park & Lake',
    bounds: { minX: 175, maxX: 520, minZ: -290, maxZ: 165 },
    center: { x: 335, z: -55 },
    accentColor: '#2ea885',
  },
  {
    id: 'highway',
    name: 'Meridian Expressway',
    bounds: { minX: -520, maxX: 520, minZ: -490, maxZ: -290 },
    center: { x: 0, z: -360 },
    accentColor: '#d8a33a',
  },
  {
    id: 'industrial',
    name: 'Harbor Industrial',
    bounds: { minX: -520, maxX: -85, minZ: 165, maxZ: 490 },
    center: { x: -295, z: 310 },
    accentColor: '#c97a40',
  },
  {
    id: 'countryside',
    name: 'Crestview Countryside',
    bounds: { minX: -85, maxX: 520, minZ: 165, maxZ: 490 },
    center: { x: 265, z: 320 },
    accentColor: '#5fa05e',
  },
] as const;

export const ROUNDABOUTS: readonly RoundaboutDef[] = [
  {
    id: 'south_roundabout',
    x: 0,
    z: 220,
    innerRadius: 12,
    outerRadius: 28,
    districtId: 'countryside',
  },
  {
    id: 'park_loop_roundabout',
    x: 455,
    z: -46,
    innerRadius: 10,
    outerRadius: 23,
    districtId: 'park',
  },
] as const;

export const WATER_BODIES: readonly WaterBodyDef[] = [
  {
    id: 'meridian_lake',
    x: 320,
    z: -46,
    radiusX: 52,
    radiusZ: 74,
    surfaceY: -0.55,
  },
  {
    id: 'countryside_pond',
    x: 320,
    z: 330,
    radiusX: 38,
    radiusZ: 28,
    surfaceY: -0.45,
  },
] as const;

export const TUNNEL_DEF = {
  id: 'north_ridge_tunnel',
  zCenter: -360,
  xMin: 185,
  xMax: 305,
  halfWidth: 12.2,
  interiorHeight: 7.4,
} as const;

export const FLYOVER_DEF = {
  id: 'north_highway_flyover',
  zCenter: -360,
  deckStartX: -72,
  deckEndX: 72,
  rampWestStartX: -152,
  rampEastEndX: 152,
  halfWidth: 11.2,
  elevationY: 5.4,
} as const;

/**
 * Master connected road network spanning all 6 districts.
 * Note: Main Meridian Blvd (x=0) and Downtown Cross Street (z=-46) preserve
 * exact Phase 1-3 coordinates and vehicle spawn location (x=2.2, z=10).
 */
export const ROAD_SEGMENTS: readonly RoadSegmentDef[] = [
  // --- North-South Spine: Meridian Blvd (passes seamlessly UNDER the Highway Flyover) ---
  {
    id: 'main_blvd_core',
    districtId: 'downtown',
    kind: 'four_lane',
    axis: 'z',
    centerX: 0,
    centerZ: -120,
    length: 624, // z from -432 to +192 (connects straight into South Roundabout at z=220)
    width: ROAD_CONFIG.width, // 16m
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: true,
  },
  {
    id: 'main_blvd_south_tail',
    districtId: 'countryside',
    kind: 'four_lane',
    axis: 'z',
    centerX: 0,
    centerZ: 345,
    length: 196, // z from 247 to 443
    width: 14,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: true,
  },

  // --- East-West Primary Cross Street (z = -46) ---
  {
    id: 'cross_west_downtown',
    districtId: 'downtown',
    kind: 'four_lane',
    axis: 'x',
    centerX: -92,
    centerZ: -46,
    length: 168, // x from -176 to -8
    width: 12,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'cross_west_residential',
    districtId: 'residential',
    kind: 'two_lane',
    axis: 'x',
    centerX: -328,
    centerZ: -46,
    length: 304, // x from -480 to -176
    width: 11,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'cross_east_downtown',
    districtId: 'downtown',
    kind: 'four_lane',
    axis: 'x',
    centerX: 92,
    centerZ: -46,
    length: 168, // x from +8 to +176
    width: 12,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'cross_east_park_west',
    districtId: 'park',
    kind: 'two_lane',
    axis: 'x',
    centerX: 222,
    centerZ: -46,
    length: 92, // x from 176 to 268
    width: 11,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'meridian_lake_bridge',
    districtId: 'park',
    kind: 'bridge',
    axis: 'x',
    centerX: 320,
    centerZ: -46,
    length: 108, // x from 266 to 374 spanning Meridian Lake
    width: 11.4,
    elevationY: 0.02,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'cross_east_park_east',
    districtId: 'park',
    kind: 'two_lane',
    axis: 'x',
    centerX: 404,
    centerZ: -46,
    length: 62, // x from 373 to 435 (connects into Park Loop Roundabout at x=455)
    width: 11,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },

  // --- North Avenue (z = -180) ---
  {
    id: 'north_ave_full',
    districtId: 'downtown',
    kind: 'four_lane',
    axis: 'x',
    centerX: 0,
    centerZ: -180,
    length: 920, // x from -460 to +460
    width: 14,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: true,
  },

  // --- South Connector Avenue (z = 120) ---
  {
    id: 'south_conn_full',
    districtId: 'downtown',
    kind: 'four_lane',
    axis: 'x',
    centerX: 0,
    centerZ: 120,
    length: 920, // x from -460 to +460
    width: 14,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: true,
  },

  // --- West Ring Avenue (x = -160) ---
  {
    id: 'west_ring_ave',
    districtId: 'downtown',
    kind: 'four_lane',
    axis: 'z',
    centerX: -160,
    centerZ: 10,
    length: 760, // z from -370 to +390 (connects Highway <-> Industrial!)
    width: 14,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: true,
  },

  // --- East Ring Avenue (x = +160) ---
  {
    id: 'east_ring_ave',
    districtId: 'downtown',
    kind: 'four_lane',
    axis: 'z',
    centerX: 160,
    centerZ: 10,
    length: 760, // z from -370 to +390 (connects Highway <-> Park <-> Countryside!)
    width: 14,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: true,
  },

  // --- Residential District Local Streets ---
  {
    id: 'res_street_inner',
    districtId: 'residential',
    kind: 'two_lane',
    axis: 'z',
    centerX: -290,
    centerZ: -30,
    length: 300, // z from -180 to +120
    width: 9.5,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'res_street_outer',
    districtId: 'residential',
    kind: 'two_lane',
    axis: 'z',
    centerX: -410,
    centerZ: -30,
    length: 300, // z from -180 to +120
    width: 9.5,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'res_outer_perimeter_west',
    districtId: 'residential',
    kind: 'two_lane',
    axis: 'z',
    centerX: -455,
    centerZ: 0,
    length: 760, // z from -380 to +380 (connects Highway <-> Residential <-> Industrial)
    width: 11,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: false,
  },

  // --- Park & Countryside Outer East Avenue (x = 455) ---
  {
    id: 'east_outer_park_south',
    districtId: 'countryside',
    kind: 'two_lane',
    axis: 'z',
    centerX: 455,
    centerZ: 178,
    length: 404, // z from -24 to +380
    width: 11,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: false,
  },
  {
    id: 'east_outer_park_north',
    districtId: 'park',
    kind: 'two_lane',
    axis: 'z',
    centerX: 455,
    centerZ: -214,
    length: 292, // z from -360 to -68
    width: 11,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: false,
  },

  // --- Six-Lane Meridian Expressway (z = -360) with Elevated Overpass & Tunnel ---
  {
    id: 'hwy_west_flat',
    districtId: 'highway',
    kind: 'highway',
    axis: 'x',
    centerX: -304,
    centerZ: -360,
    length: 312, // x from -460 to -148
    width: 22.4,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: true,
  },
  {
    id: 'hwy_ramp_west',
    districtId: 'highway',
    kind: 'ramp',
    axis: 'x',
    centerX: -112,
    centerZ: -360,
    length: 80, // x from -152 to -72 rising smoothly 0 -> 5.4m
    width: 22.4,
    elevationY: 2.7,
    startElevY: 0,
    endElevY: FLYOVER_DEF.elevationY,
    hasSidewalks: false,
    hasDivider: true,
  },
  {
    id: 'hwy_flyover_deck',
    districtId: 'highway',
    kind: 'six_lane',
    axis: 'x',
    centerX: 0,
    centerZ: -360,
    length: 144, // x from -72 to +72 spanning cleanly OVER Meridian Blvd
    width: 22.4,
    elevationY: FLYOVER_DEF.elevationY,
    hasSidewalks: false,
    hasDivider: true,
  },
  {
    id: 'hwy_ramp_east',
    districtId: 'highway',
    kind: 'ramp',
    axis: 'x',
    centerX: 112,
    centerZ: -360,
    length: 80, // x from 72 to 152 descending smoothly 5.4 -> 0m
    width: 22.4,
    elevationY: 2.7,
    startElevY: FLYOVER_DEF.elevationY,
    endElevY: 0,
    hasSidewalks: false,
    hasDivider: true,
  },
  {
    id: 'hwy_tunnel_approach_w',
    districtId: 'highway',
    kind: 'highway',
    axis: 'x',
    centerX: 168,
    centerZ: -360,
    length: 36, // x from 150 to 186
    width: 22.4,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: true,
  },
  {
    id: 'hwy_north_ridge_tunnel',
    districtId: 'highway',
    kind: 'tunnel',
    axis: 'x',
    centerX: 245,
    centerZ: -360,
    length: 120, // x from 185 to 305 inside North Ridge mountain
    width: 22.4,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: true,
  },
  {
    id: 'hwy_east_flat',
    districtId: 'highway',
    kind: 'highway',
    axis: 'x',
    centerX: 382,
    centerZ: -360,
    length: 158, // x from 303 to 461
    width: 22.4,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: true,
  },

  // --- South Service / Industrial / Countryside Boulevard (z = 220 & z = 380) ---
  {
    id: 'mid_south_west_ind',
    districtId: 'industrial',
    kind: 'four_lane',
    axis: 'x',
    centerX: -242,
    centerZ: 220,
    length: 430, // x from -457 to -27 (connects into South Roundabout)
    width: 14,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
  },
  {
    id: 'mid_south_east_country',
    districtId: 'countryside',
    kind: 'two_lane',
    axis: 'x',
    centerX: 242,
    centerZ: 220,
    length: 430, // x from +27 to +457 (connects into South Roundabout)
    width: 11,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: false,
  },
  {
    id: 'south_perimeter_highway',
    districtId: 'countryside',
    kind: 'four_lane',
    axis: 'x',
    centerX: 0,
    centerZ: 380,
    length: 922, // x from -461 to +461
    width: 14,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: true,
  },
  {
    id: 'industrial_haul_west',
    districtId: 'industrial',
    kind: 'four_lane',
    axis: 'z',
    centerX: -310,
    centerZ: 250,
    length: 262, // z from 119 to 381
    width: 14,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: false,
  },
  {
    id: 'country_scenic_connector',
    districtId: 'countryside',
    kind: 'two_lane',
    axis: 'z',
    centerX: 300,
    centerZ: 170,
    length: 102, // z from 119 to 221
    width: 10,
    elevationY: 0,
    hasSidewalks: false,
    hasDivider: false,
  },

  // --- One-Way Downtown Loop Slip Lanes (framing the central plaza blocks) ---
  {
    id: 'oneway_plaza_west',
    districtId: 'downtown',
    kind: 'one_way',
    axis: 'z',
    centerX: -80,
    centerZ: 37,
    length: 168, // z from -47 to +121
    width: 8.2,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
    oneWayDir: 1,
  },
  {
    id: 'oneway_plaza_east',
    districtId: 'downtown',
    kind: 'one_way',
    axis: 'z',
    centerX: 80,
    centerZ: 37,
    length: 168, // z from -47 to +121
    width: 8.2,
    elevationY: 0,
    hasSidewalks: true,
    hasDivider: false,
    oneWayDir: -1,
  },
] as const;

export const GPS_NODES: readonly GpsNode[] = [
  { id: 'dt_center', x: 0, z: -46, districtId: 'downtown', neighbors: ['dt_north', 'dt_south', 'res_center', 'park_bridge_w'] },
  { id: 'dt_north', x: 0, z: -180, districtId: 'downtown', neighbors: ['dt_center', 'dt_nw', 'dt_ne', 'hwy_center_under'] },
  { id: 'dt_south', x: 0, z: 120, districtId: 'downtown', neighbors: ['dt_center', 'roundabout_s', 'dt_sw', 'dt_se'] },
  { id: 'dt_nw', x: -160, z: -180, districtId: 'downtown', neighbors: ['dt_north', 'hwy_w_ramp', 'res_north', 'dt_sw'] },
  { id: 'dt_ne', x: 160, z: -180, districtId: 'downtown', neighbors: ['dt_north', 'hwy_e_ramp', 'park_ne', 'dt_se'] },
  { id: 'dt_sw', x: -160, z: 120, districtId: 'downtown', neighbors: ['dt_south', 'dt_nw', 'ind_north', 'res_sw'] },
  { id: 'dt_se', x: 160, z: 120, districtId: 'downtown', neighbors: ['dt_south', 'dt_ne', 'country_n', 'park_se'] },
  { id: 'res_center', x: -290, z: -46, districtId: 'residential', neighbors: ['dt_center', 'res_north', 'res_outer_mid'] },
  { id: 'res_north', x: -290, z: -180, districtId: 'residential', neighbors: ['dt_nw', 'res_center', 'res_outer_nw'] },
  { id: 'res_sw', x: -455, z: 120, districtId: 'residential', neighbors: ['dt_sw', 'res_outer_mid', 'ind_sw'] },
  { id: 'res_outer_nw', x: -455, z: -180, districtId: 'residential', neighbors: ['res_north', 'res_outer_mid', 'hwy_far_w'] },
  { id: 'res_outer_mid', x: -455, z: -46, districtId: 'residential', neighbors: ['res_center', 'res_outer_nw', 'res_sw'] },
  { id: 'hwy_far_w', x: -455, z: -360, districtId: 'highway', neighbors: ['res_outer_nw', 'hwy_w_ramp'] },
  { id: 'hwy_w_ramp', x: -160, z: -360, districtId: 'highway', neighbors: ['hwy_far_w', 'dt_nw', 'hwy_center_over'] },
  { id: 'hwy_center_over', x: 0, z: -360, districtId: 'highway', neighbors: ['hwy_w_ramp', 'hwy_e_ramp'] },
  { id: 'hwy_center_under', x: 0, z: -360, districtId: 'highway', neighbors: ['dt_north'] },
  { id: 'hwy_e_ramp', x: 160, z: -360, districtId: 'highway', neighbors: ['hwy_center_over', 'dt_ne', 'hwy_far_e'] },
  { id: 'hwy_far_e', x: 455, z: -360, districtId: 'highway', neighbors: ['hwy_e_ramp', 'park_ne'] },
  { id: 'park_bridge_w', x: 266, z: -46, districtId: 'park', neighbors: ['dt_center', 'park_loop'] },
  { id: 'park_loop', x: 455, z: -46, districtId: 'park', neighbors: ['park_bridge_w', 'park_ne', 'park_se'] },
  { id: 'park_ne', x: 455, z: -180, districtId: 'park', neighbors: ['dt_ne', 'park_loop', 'hwy_far_e'] },
  { id: 'park_se', x: 455, z: 120, districtId: 'park', neighbors: ['dt_se', 'park_loop', 'country_e'] },
  { id: 'roundabout_s', x: 0, z: 220, districtId: 'countryside', neighbors: ['dt_south', 'ind_mid', 'country_e', 'south_p_mid'] },
  { id: 'ind_north', x: -160, z: 220, districtId: 'industrial', neighbors: ['dt_sw', 'roundabout_s', 'ind_mid', 'ind_se'] },
  { id: 'ind_mid', x: -310, z: 220, districtId: 'industrial', neighbors: ['ind_north', 'ind_sw', 'ind_p_mid'] },
  { id: 'ind_sw', x: -455, z: 380, districtId: 'industrial', neighbors: ['res_sw', 'ind_p_mid'] },
  { id: 'ind_p_mid', x: -310, z: 380, districtId: 'industrial', neighbors: ['ind_sw', 'ind_mid', 'ind_se'] },
  { id: 'ind_se', x: -160, z: 380, districtId: 'industrial', neighbors: ['ind_p_mid', 'ind_north', 'south_p_mid'] },
  { id: 'south_p_mid', x: 0, z: 380, districtId: 'countryside', neighbors: ['roundabout_s', 'ind_se', 'country_se'] },
  { id: 'country_n', x: 300, z: 120, districtId: 'countryside', neighbors: ['dt_se', 'country_e'] },
  { id: 'country_e', x: 455, z: 220, districtId: 'countryside', neighbors: ['park_se', 'roundabout_s', 'country_n', 'country_far_se'] },
  { id: 'country_se', x: 160, z: 380, districtId: 'countryside', neighbors: ['south_p_mid', 'dt_se', 'country_far_se'] },
  { id: 'country_far_se', x: 455, z: 380, districtId: 'countryside', neighbors: ['country_se', 'country_e'] },
] as const;

export function getChunkKey(x: number, z: number): string {
  const cx = Math.floor(x / CHUNK_SIZE);
  const cz = Math.floor(z / CHUNK_SIZE);
  return `${cx},${cz}`;
}

export function getDistrictAt(x: number, z: number): DistrictDefinition {
  for (const d of DISTRICTS) {
    if (x >= d.bounds.minX && x <= d.bounds.maxX && z >= d.bounds.minZ && z <= d.bounds.maxZ) {
      return d;
    }
  }
  return DISTRICTS[0];
}

export function getWorldMapData() {
  return {
    bounds: OPEN_WORLD_BOUNDS,
    chunkSize: CHUNK_SIZE,
    districts: DISTRICTS,
    roads: ROAD_SEGMENTS,
    roundabouts: ROUNDABOUTS,
    waterBodies: WATER_BODIES,
    gpsNodes: GPS_NODES,
  };
}

/**
 * Checks if a world point lies inside any drivable roadway, ramp, bridge, tunnel, or roundabout ring.
 */
export function isOnAnyRoad(x: number, z: number, margin = 0): boolean {
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const r = ROAD_SEGMENTS[i];
    const halfLen = r.length * 0.5 + margin;
    const halfW = r.width * 0.5 + margin;
    if (r.axis === 'x') {
      if (Math.abs(x - r.centerX) <= halfLen && Math.abs(z - r.centerZ) <= halfW) {
        return true;
      }
    } else {
      if (Math.abs(z - r.centerZ) <= halfLen && Math.abs(x - r.centerX) <= halfW) {
        return true;
      }
    }
  }

  for (let i = 0; i < ROUNDABOUTS.length; i++) {
    const rb = ROUNDABOUTS[i];
    const dist = Math.hypot(x - rb.x, z - rb.z);
    if (dist >= rb.innerRadius - margin && dist <= rb.outerRadius + margin) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true if point sits inside a scenic water lake (excluding road bridge decks crossing over it).
 */
export function isInWater(x: number, z: number, margin = 0): boolean {
  for (let i = 0; i < WATER_BODIES.length; i++) {
    const w = WATER_BODIES[i];
    const nx = (x - w.x) / Math.max(1, w.radiusX + margin);
    const nz = (z - w.z) / Math.max(1, w.radiusZ + margin);
    if (nx * nx + nz * nz <= 1) {
      // Road bridge decks cross safely over water
      if (Math.abs(z - -46) <= 6.2 && w.id === 'meridian_lake') return false;
      return true;
    }
  }
  return false;
}

/**
 * Evaluates road/sidewalk/bridge/overpass elevation Y at (x, z), accounting for
 * the two-level North Highway Flyover at z=-360 using the vehicle's currentY.
 */
export function getSurfaceHeightAt(
  x: number,
  z: number,
  currentY = 0
): { y: number; onSidewalk: boolean; onElevatedDeck: boolean } {
  // 1. Check elevated highway overpass deck & smooth sloped ramps when vehicle is near/on them
  if (Math.abs(z - FLYOVER_DEF.zCenter) <= FLYOVER_DEF.halfWidth) {
    // West ramp: rises 0 -> elevationY over [-152, -72]
    if (x >= FLYOVER_DEF.rampWestStartX && x < FLYOVER_DEF.deckStartX) {
      const t = (x - FLYOVER_DEF.rampWestStartX) / (FLYOVER_DEF.deckStartX - FLYOVER_DEF.rampWestStartX);
      const rampY = clamp(t, 0, 1) * FLYOVER_DEF.elevationY;
      if (currentY >= rampY - 1.8) {
        return { y: rampY, onSidewalk: false, onElevatedDeck: rampY > 0.3 };
      }
    }
    // Flat overpass deck over Meridian Blvd
    if (x >= FLYOVER_DEF.deckStartX && x <= FLYOVER_DEF.deckEndX && currentY >= 2.6) {
      return { y: FLYOVER_DEF.elevationY, onSidewalk: false, onElevatedDeck: true };
    }
    // East ramp: descends elevationY -> 0 over [72, 152]
    if (x > FLYOVER_DEF.deckEndX && x <= FLYOVER_DEF.rampEastEndX) {
      const t = 1 - (x - FLYOVER_DEF.deckEndX) / (FLYOVER_DEF.rampEastEndX - FLYOVER_DEF.deckEndX);
      const rampY = clamp(t, 0, 1) * FLYOVER_DEF.elevationY;
      if (currentY >= rampY - 1.8) {
        return { y: rampY, onSidewalk: false, onElevatedDeck: rampY > 0.3 };
      }
    }
  }

  // 2. Check ground-level roads & bridges & roundabouts
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const r = ROAD_SEGMENTS[i];
    if (r.kind === 'ramp' || r.kind === 'six_lane') continue; // handled above
    const halfLen = r.length * 0.5;
    const halfW = r.width * 0.5;
    const hit =
      r.axis === 'x'
        ? Math.abs(x - r.centerX) <= halfLen && Math.abs(z - r.centerZ) <= halfW
        : Math.abs(z - r.centerZ) <= halfLen && Math.abs(x - r.centerX) <= halfW;
    if (hit) {
      return { y: r.elevationY, onSidewalk: false, onElevatedDeck: false };
    }
  }

  for (let i = 0; i < ROUNDABOUTS.length; i++) {
    const rb = ROUNDABOUTS[i];
    const dist = Math.hypot(x - rb.x, z - rb.z);
    if (dist >= rb.innerRadius && dist <= rb.outerRadius) {
      return { y: 0, onSidewalk: false, onElevatedDeck: false };
    }
  }

  // 3. Raised urban sidewalks adjacent to sidewalk-enabled roads
  const swPad = 5.4;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const r = ROAD_SEGMENTS[i];
    if (!r.hasSidewalks || r.kind === 'ramp' || r.kind === 'six_lane' || r.kind === 'bridge') continue;
    const halfLen = r.length * 0.5;
    const halfW = r.width * 0.5;
    if (r.axis === 'x') {
      if (Math.abs(x - r.centerX) <= halfLen && Math.abs(z - r.centerZ) <= halfW + swPad) {
        return { y: ROAD_CONFIG.sidewalkHeight, onSidewalk: true, onElevatedDeck: false };
      }
    } else {
      if (Math.abs(z - r.centerZ) <= halfLen && Math.abs(x - r.centerX) <= halfW + swPad) {
        return { y: ROAD_CONFIG.sidewalkHeight, onSidewalk: true, onElevatedDeck: false };
      }
    }
  }

  return { y: -0.02, onSidewalk: false, onElevatedDeck: false };
}
