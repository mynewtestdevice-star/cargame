import { clamp } from '../../utils/math';
import { ROAD_SEGMENTS, type RoadKind, type RoadSegmentDef } from '../world/worldNetwork';
import type { LaneEdge, TrafficSignalState, TrafficVehicleSpec, VehicleCategory } from './types';

export const VEHICLE_SPECS: Record<VehicleCategory, TrafficVehicleSpec> = {
  sedan: {
    category: 'sedan',
    length: 4.5,
    width: 1.88,
    height: 1.44,
    wheelRadius: 0.34,
    wheelBase: 2.75,
    trackHalfWidth: 0.84,
    maxSpeedMs: 26,
    accelMs2: 3.1,
    comfortBrakeMs2: 3.8,
    maxBrakeMs2: 8.5,
    minFollowGapM: 4.2,
    headwaySec: 1.45,
    palette: [0xcbd5e1, 0x1e3a5f, 0x6b2d38, 0x374151, 0x4b5e4c, 0xd8d2c7, 0x24303e],
    spawnWeight: 26,
  },
  suv: {
    category: 'suv',
    length: 4.85,
    width: 2.04,
    height: 1.82,
    wheelRadius: 0.4,
    wheelBase: 2.95,
    trackHalfWidth: 0.92,
    maxSpeedMs: 24,
    accelMs2: 2.7,
    comfortBrakeMs2: 3.6,
    maxBrakeMs2: 8.0,
    minFollowGapM: 4.6,
    headwaySec: 1.55,
    palette: [0x262b30, 0xe8ecf0, 0x4d5d53, 0x5c4b3b, 0x274059, 0x7c858e],
    spawnWeight: 20,
  },
  hatchback: {
    category: 'hatchback',
    length: 4.05,
    width: 1.8,
    height: 1.46,
    wheelRadius: 0.32,
    wheelBase: 2.52,
    trackHalfWidth: 0.8,
    maxSpeedMs: 24,
    accelMs2: 3.0,
    comfortBrakeMs2: 4.0,
    maxBrakeMs2: 8.8,
    minFollowGapM: 3.9,
    headwaySec: 1.35,
    palette: [0xc94a3c, 0x3275a8, 0xd4a438, 0xe5e7eb, 0x4e7561, 0x636675],
    spawnWeight: 16,
  },
  sports: {
    category: 'sports',
    length: 4.42,
    width: 1.96,
    height: 1.24,
    wheelRadius: 0.34,
    wheelBase: 2.66,
    trackHalfWidth: 0.88,
    maxSpeedMs: 31,
    accelMs2: 4.4,
    comfortBrakeMs2: 4.6,
    maxBrakeMs2: 10.2,
    minFollowGapM: 4.4,
    headwaySec: 1.3,
    palette: [0xb91c28, 0xd97706, 0x0f766e, 0xe2e8f0, 0x2563eb, 0x18181b],
    spawnWeight: 9,
  },
  van: {
    category: 'van',
    length: 5.15,
    width: 2.08,
    height: 2.05,
    wheelRadius: 0.38,
    wheelBase: 3.2,
    trackHalfWidth: 0.94,
    maxSpeedMs: 22,
    accelMs2: 2.2,
    comfortBrakeMs2: 3.3,
    maxBrakeMs2: 7.5,
    minFollowGapM: 5.0,
    headwaySec: 1.65,
    palette: [0xe6eaee, 0x94a3b8, 0x364d66, 0x64748b],
    spawnWeight: 10,
  },
  delivery: {
    category: 'delivery',
    length: 6.1,
    width: 2.22,
    height: 2.75,
    wheelRadius: 0.44,
    wheelBase: 3.85,
    trackHalfWidth: 0.98,
    maxSpeedMs: 20,
    accelMs2: 1.85,
    comfortBrakeMs2: 3.0,
    maxBrakeMs2: 7.0,
    minFollowGapM: 5.6,
    headwaySec: 1.75,
    palette: [0xf1f5f9, 0xd6cfc2, 0xc7d2de],
    spawnWeight: 8,
  },
  bus: {
    category: 'bus',
    length: 9.2,
    width: 2.48,
    height: 3.05,
    wheelRadius: 0.48,
    wheelBase: 5.6,
    trackHalfWidth: 1.1,
    maxSpeedMs: 18,
    accelMs2: 1.5,
    comfortBrakeMs2: 2.6,
    maxBrakeMs2: 6.4,
    minFollowGapM: 6.8,
    headwaySec: 1.9,
    palette: [0x215d8f, 0x2d7a64, 0xc4952d],
    spawnWeight: 5,
  },
  truck: {
    category: 'truck',
    length: 8.4,
    width: 2.42,
    height: 3.1,
    wheelRadius: 0.48,
    wheelBase: 5.2,
    trackHalfWidth: 1.08,
    maxSpeedMs: 21,
    accelMs2: 1.55,
    comfortBrakeMs2: 2.7,
    maxBrakeMs2: 6.5,
    minFollowGapM: 6.6,
    headwaySec: 1.85,
    palette: [0xb45309, 0x475569, 0x7f1d1d, 0x3f6212, 0xdbeafe],
    spawnWeight: 6,
  },
};

export const VEHICLE_CATEGORY_ORDER: readonly VehicleCategory[] = [
  'sedan',
  'suv',
  'hatchback',
  'sports',
  'van',
  'delivery',
  'bus',
  'truck',
];

function getRoadSpeedLimitMs(kind: RoadKind): number {
  switch (kind) {
    case 'highway':
    case 'six_lane':
    case 'tunnel':
    case 'ramp':
      return 24.5; // ~88 km/h
    case 'four_lane':
      return 15.8; // ~57 km/h
    case 'bridge':
      return 12.8; // ~46 km/h
    case 'two_lane':
      return 12.2; // ~44 km/h
    case 'one_way':
      return 10.8; // ~39 km/h
  }
}

export interface SignalDefinition {
  id: string;
  x: number;
  z: number;
  cycleSec: number;
  nsGreenSec: number;
  ewGreenSec: number;
  yellowSec: number;
  allRedSec: number;
  phaseOffsetSec: number;
  hasCrosswalk: boolean;
}

export const TRAFFIC_SIGNAL_DEFS: readonly SignalDefinition[] = [
  { id: 'sig_dt_center', x: 0, z: -46, cycleSec: 26, nsGreenSec: 10, ewGreenSec: 10, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 0, hasCrosswalk: true },
  { id: 'sig_dt_north', x: 0, z: -180, cycleSec: 26, nsGreenSec: 11, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 6.5, hasCrosswalk: true },
  { id: 'sig_dt_south', x: 0, z: 120, cycleSec: 26, nsGreenSec: 11, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 13.0, hasCrosswalk: true },
  { id: 'sig_w_ring_mid', x: -160, z: -46, cycleSec: 24, nsGreenSec: 9, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 4.0, hasCrosswalk: false },
  { id: 'sig_e_ring_mid', x: 160, z: -46, cycleSec: 24, nsGreenSec: 9, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 9.0, hasCrosswalk: false },
  { id: 'sig_w_ring_n', x: -160, z: -180, cycleSec: 24, nsGreenSec: 9, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 1.5, hasCrosswalk: false },
  { id: 'sig_e_ring_n', x: 160, z: -180, cycleSec: 24, nsGreenSec: 9, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 11.5, hasCrosswalk: false },
  { id: 'sig_w_ring_s', x: -160, z: 120, cycleSec: 24, nsGreenSec: 9, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 5.5, hasCrosswalk: false },
  { id: 'sig_e_ring_s', x: 160, z: 120, cycleSec: 24, nsGreenSec: 9, ewGreenSec: 9, yellowSec: 2.5, allRedSec: 0.5, phaseOffsetSec: 15.5, hasCrosswalk: false },
];

export function evaluateSignalState(def: SignalDefinition, simTimeSec: number): TrafficSignalState {
  const t = ((simTimeSec + def.phaseOffsetSec) % def.cycleSec + def.cycleSec) % def.cycleSec;
  const nsEndGreen = def.nsGreenSec;
  const nsEndYellow = nsEndGreen + def.yellowSec;
  const nsEndAllRed = nsEndYellow + def.allRedSec;
  const ewEndGreen = nsEndAllRed + def.ewGreenSec;
  const ewEndYellow = ewEndGreen + def.yellowSec;

  let nsColor: TrafficSignalState['nsColor'] = 'red';
  let ewColor: TrafficSignalState['ewColor'] = 'red';
  let pedestrianNsWalk = false;
  let pedestrianEwWalk = false;

  if (t < nsEndGreen) {
    nsColor = 'green';
    ewColor = 'red';
    pedestrianNsWalk = def.hasCrosswalk && t < nsEndGreen - 1.5;
  } else if (t < nsEndYellow) {
    nsColor = 'yellow';
    ewColor = 'red';
  } else if (t < nsEndAllRed) {
    nsColor = 'red';
    ewColor = 'red';
  } else if (t < ewEndGreen) {
    nsColor = 'red';
    ewColor = 'green';
    pedestrianEwWalk = def.hasCrosswalk && t < ewEndGreen - 1.5;
  } else if (t < ewEndYellow) {
    nsColor = 'red';
    ewColor = 'yellow';
  } else {
    nsColor = 'red';
    ewColor = 'red';
  }

  return {
    id: def.id,
    x: def.x,
    z: def.z,
    cycleSec: def.cycleSec,
    nsGreenSec: def.nsGreenSec,
    ewGreenSec: def.ewGreenSec,
    yellowSec: def.yellowSec,
    allRedSec: def.allRedSec,
    phaseOffsetSec: def.phaseOffsetSec,
    nsColor,
    ewColor,
    pedestrianNsWalk,
    pedestrianEwWalk,
    hasCrosswalk: def.hasCrosswalk,
  };
}

/**
 * Returns lane perpendicular offsets for a right-hand driving road segment.
 * For axis='z' (facing -Z northbound -> right is +X; facing +Z southbound -> right is -X).
 * For axis='x' (facing +X eastbound -> right is +Z; facing -X westbound -> right is -Z).
 */
function getRoadLaneOffsets(seg: RoadSegmentDef): Array<{ offset: number; dir: 1 | -1; laneIndex: number }> {
  if (seg.kind === 'one_way') {
    return [{ offset: 0, dir: seg.oneWayDir ?? 1, laneIndex: 0 }];
  }

  // Keep right-hand traffic aligned cleanly with Phase 1-3 MAIN_LANE_CENTERS on Meridian Blvd
  if (seg.id === 'main_blvd_core') {
    return [
      { offset: 2.2, dir: -1, laneIndex: 0 },
      { offset: 5.8, dir: -1, laneIndex: 1 },
      { offset: -2.2, dir: 1, laneIndex: 0 },
      { offset: -5.8, dir: 1, laneIndex: 1 },
    ];
  }

  if (seg.kind === 'highway' || seg.kind === 'six_lane' || seg.kind === 'tunnel' || seg.kind === 'ramp') {
    // 2 primary lanes per side on the expressway (keeps clear of concrete center Jersey divider)
    return [
      { offset: 3.8, dir: 1, laneIndex: 0 },
      { offset: 7.4, dir: 1, laneIndex: 1 },
      { offset: -3.8, dir: -1, laneIndex: 0 },
      { offset: -7.4, dir: -1, laneIndex: 1 },
    ];
  }

  if (seg.width >= 14) {
    const signForDir = (d: 1 | -1): number => (seg.axis === 'z' ? -d : d);
    return [
      { offset: 2.4 * signForDir(1), dir: 1, laneIndex: 0 },
      { offset: 5.2 * signForDir(1), dir: 1, laneIndex: 1 },
      { offset: 2.4 * signForDir(-1), dir: -1, laneIndex: 0 },
      { offset: 5.2 * signForDir(-1), dir: -1, laneIndex: 1 },
    ];
  }

  const signForDir = (d: 1 | -1): number => (seg.axis === 'z' ? -d : d);
  return [
    { offset: 2.75 * signForDir(1), dir: 1, laneIndex: 0 },
    { offset: 2.75 * signForDir(-1), dir: -1, laneIndex: 0 },
  ];
}

export interface TrafficGraph {
  edges: Map<string, LaneEdge>;
  edgeList: LaneEdge[];
  highwayEdgeIds: string[];
  signals: readonly SignalDefinition[];
}

export function getEdgePoseAtDist(
  edge: LaneEdge,
  distM: number
): { x: number; y: number; z: number; headingRad: number; pitchRad: number } {
  const t = edge.length > 0.001 ? clamp(distM / edge.length, 0, 1) : 0;
  const along = edge.startCoord + (edge.endCoord - edge.startCoord) * t;
  const y = edge.startElevY + (edge.endElevY - edge.startElevY) * t;
  const dy = edge.endElevY - edge.startElevY;
  const pitchRad = edge.length > 0.1 ? Math.atan2(dy, edge.length) : 0;

  if (edge.axis === 'z') {
    const x = edge.fixedCoord;
    const z = along;
    // Local -Z is car forward -> dir=-1 => heading 0, dir=+1 => heading PI
    const headingRad = edge.dir === -1 ? 0 : Math.PI;
    return { x, y, z, headingRad, pitchRad };
  } else {
    const x = along;
    const z = edge.fixedCoord;
    // heading = -PI/2 faces +X, heading = +PI/2 faces -X
    const headingRad = edge.dir === 1 ? -Math.PI * 0.5 : Math.PI * 0.5;
    return { x, y, z, headingRad, pitchRad };
  }
}

/**
 * Builds the directed road-lane graph directly from Phase 4 ROAD_SEGMENTS.
 * Splits major ground segments cleanly at intersections so vehicles stop at
 * red lights, reserve intersections, and turn onto connected cross streets.
 */
export function buildTrafficGraph(): TrafficGraph {
  const edges = new Map<string, LaneEdge>();
  const edgeList: LaneEdge[] = [];
  const highwayEdgeIds: string[] = [];

  // Major cross-cutting coordinates for splitting long corridors into drivable blocks
  const zSplits = [-360, -180, -46, 120, 220, 380];
  const xSplits = [-455, -310, -290, -160, 0, 160, 300, 455];

  const signalByCoord = new Map<string, SignalDefinition>();
  for (const s of TRAFFIC_SIGNAL_DEFS) {
    signalByCoord.set(`${s.x},${s.z}`, s);
  }

  for (const seg of ROAD_SEGMENTS) {
    const isHwy =
      seg.kind === 'highway' ||
      seg.kind === 'six_lane' ||
      seg.kind === 'tunnel' ||
      seg.kind === 'ramp';
    const speedLimitMs = getRoadSpeedLimitMs(seg.kind);
    const segMin = (seg.axis === 'x' ? seg.centerX : seg.centerZ) - seg.length * 0.5;
    const segMax = (seg.axis === 'x' ? seg.centerX : seg.centerZ) + seg.length * 0.5;

    // Collect split points strictly inside this road segment (don't split elevated deck or ramps!)
    const splits: number[] = [segMin];
    if (seg.kind !== 'ramp' && seg.kind !== 'six_lane' && seg.kind !== 'bridge' && seg.kind !== 'tunnel') {
      const candidates = seg.axis === 'z' ? zSplits : xSplits;
      for (const c of candidates) {
        // Leave ground-level main_blvd_core passing smoothly underneath z=-360 flyover
        if (seg.id === 'main_blvd_core' && c === -360) continue;
        // Skip unrelated cross coordinates where the road doesn't actually intersect
        if (seg.axis === 'x' && Math.abs(seg.centerZ - -360) < 1 && (c === 0 || c === -310 || c === -290 || c === 300)) {
          continue;
        }
        if (c > segMin + 14 && c < segMax - 14) {
          splits.push(c);
        }
      }
    }
    splits.push(segMax);

    const laneDefs = getRoadLaneOffsets(seg);

    for (const ld of laneDefs) {
      const fixedCoord = (seg.axis === 'x' ? seg.centerZ : seg.centerX) + ld.offset;
      const ordered = ld.dir === 1 ? splits : [...splits].reverse();

      for (let i = 0; i < ordered.length - 1; i++) {
        const rawStart = ordered[i];
        const rawEnd = ordered[i + 1];
        const len = Math.abs(rawEnd - rawStart);
        if (len < 10) continue;

        // Compute elevation along ramp endpoints when splitting isn't active
        let startElev = seg.elevationY;
        let endElev = seg.elevationY;
        if (seg.kind === 'ramp' && seg.startElevY !== undefined && seg.endElevY !== undefined) {
          startElev = ld.dir === 1 ? seg.startElevY : seg.endElevY;
          endElev = ld.dir === 1 ? seg.endElevY : seg.startElevY;
        }

        // Check if exit coordinate matches a ground-level traffic signal
        let exitSignalId: string | null = null;
        if (!isHwy || seg.kind === 'highway') {
          const exitX = seg.axis === 'x' ? rawEnd : seg.centerX;
          const exitZ = seg.axis === 'z' ? rawEnd : seg.centerZ;
          const sig = signalByCoord.get(`${Math.round(exitX)},${Math.round(exitZ)}`);
          if (sig) exitSignalId = sig.id;
        }

        const id = `${seg.id}_l${ld.laneIndex}_${ld.dir > 0 ? 'p' : 'n'}_${i}`;
        const edge: LaneEdge = {
          id,
          roadId: seg.id,
          axis: seg.axis,
          dir: ld.dir,
          fixedCoord,
          startCoord: rawStart,
          endCoord: rawEnd,
          length: len,
          speedLimitMs,
          elevationY: seg.elevationY,
          startElevY: startElev,
          endElevY: endElev,
          isHighway: isHwy,
          laneIndex: ld.laneIndex,
          nextEdgeIds: [],
          exitSignalId,
        };
        edges.set(id, edge);
        edgeList.push(edge);
        if (isHwy) highwayEdgeIds.push(id);
      }
    }
  }

  // Connect directed edge exits to matching straight/left/right entry edges at same elevation!
  for (const from of edgeList) {
    const endPose = getEdgePoseAtDist(from, from.length);

    for (const to of edgeList) {
      if (from.id === to.id) continue;
      // Do not allow U-turns onto exact opposite lane of the same road block
      if (from.axis === to.axis && from.dir !== to.dir && Math.abs(from.endCoord - to.startCoord) < 12) {
        continue;
      }

      const startPose = getEdgePoseAtDist(to, 0);
      const dist = Math.hypot(endPose.x - startPose.x, endPose.z - startPose.z);
      const elevDiff = Math.abs(endPose.y - startPose.y);

      if (elevDiff > 1.2) continue;

      if (from.axis === to.axis && from.dir === to.dir) {
        // Straight continuation (must stay aligned in same lane / highway corridor)
        const lateral = Math.abs(from.fixedCoord - to.fixedCoord);
        const alongGap = (to.startCoord - from.endCoord) * from.dir;
        if (lateral < 3.2 && alongGap >= -12 && alongGap <= 18) {
          from.nextEdgeIds.push(to.id);
        }
      } else if (from.axis !== to.axis) {
        // Right or left turn at an intersection (skip turning directly onto/off elevated flyover deck)
        if (from.endElevY > 0.5 || to.startElevY > 0.5) continue;
        if (dist <= 26) {
          // Ensure intersection corner matches logically (not jumping across a full block)
          const alongToEnd = Math.abs(
            from.axis === 'z' ? startPose.z - endPose.z : startPose.x - endPose.x
          );
          const acrossToStart = Math.abs(
            from.axis === 'z' ? startPose.x - endPose.x : startPose.z - endPose.z
          );
          if (alongToEnd <= 14 && acrossToStart <= 20) {
            from.nextEdgeIds.push(to.id);
          }
        }
      }
    }

    // Prioritize continuing straight if no direct highway turn exists
    if (from.nextEdgeIds.length > 4) {
      // Keep straight option plus nearest few clean turns
      const straight = from.nextEdgeIds.filter((nid) => {
        const ne = edges.get(nid)!;
        return ne.axis === from.axis && ne.dir === from.dir;
      });
      const turns = from.nextEdgeIds
        .filter((nid) => {
          const ne = edges.get(nid)!;
          return ne.axis !== from.axis;
        })
        .slice(0, 3);
      from.nextEdgeIds = [...straight, ...turns];
    }
  }

  return {
    edges,
    edgeList,
    highwayEdgeIds,
    signals: TRAFFIC_SIGNAL_DEFS,
  };
}
