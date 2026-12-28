import { GPS_NODES, getDistrictAt, type GpsNode } from '../world/worldNetwork';

export interface GpsPoint {
  x: number;
  z: number;
}

export interface GasStationPoi {
  id: string;
  name: string;
  x: number;
  z: number;
  radiusM: number;
  districtName: string;
}

/**
 * Exact coordinates of the existing fuel stations built in worldContent.ts.
 */
export const GAS_STATIONS: readonly GasStationPoi[] = [
  {
    id: 'ind_gas_station_1',
    name: 'Harbor Fuel Station',
    x: -192,
    z: 168,
    radiusM: 22,
    districtName: 'Harbor Industrial',
  },
  {
    id: 'country_gas_station',
    name: 'Crestview Fuel & Service',
    x: 78,
    z: 178,
    radiusM: 22,
    districtName: 'Crestview Countryside',
  },
] as const;

export interface GpsRoute {
  destination: GpsPoint;
  destinationLabel: string;
  nodeIds: string[];
  waypoints: GpsPoint[];
  totalDistanceM: number;
  remainingDistanceM: number;
  etaSeconds: number;
  arrived: boolean;
}

const NODE_BY_ID = new Map<string, GpsNode>(GPS_NODES.map((n) => [n.id, n]));

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

/**
 * Finds the nearest road intersection node in GPS_NODES for any world coordinate.
 */
export function findNearestGpsNode(x: number, z: number, excludeIds?: Set<string>): GpsNode {
  let best: GpsNode = GPS_NODES[0];
  let bestD = Infinity;
  for (let i = 0; i < GPS_NODES.length; i++) {
    const node = GPS_NODES[i];
    if (excludeIds?.has(node.id)) continue;
    const d = dist2D(x, z, node.x, node.z);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/**
 * Checks whether the player is currently inside a gas station refueling zone.
 */
export function getNearbyGasStation(x: number, z: number): GasStationPoi | null {
  for (let i = 0; i < GAS_STATIONS.length; i++) {
    const s = GAS_STATIONS[i];
    if (dist2D(x, z, s.x, s.z) <= s.radiusM) return s;
  }
  return null;
}

/**
 * Computes average road cruising speed (m/s) along a segment for realistic ETA.
 */
function segmentCruiseSpeedMs(a: GpsPoint, b: GpsPoint): number {
  // North Meridian Expressway corridor runs faster than urban grid
  if (Math.abs(a.z - -360) < 20 && Math.abs(b.z - -360) < 20) return 26; // ~94 km/h
  return 16; // ~58 km/h urban cruising
}

/**
 * A* shortest-path search over the connected GPS_NODES road graph.
 * Returns null only if start and goal are in disconnected components.
 */
export function computeShortestNodePath(startId: string, goalId: string): string[] | null {
  if (startId === goalId) return [startId];
  const goal = NODE_BY_ID.get(goalId);
  if (!goal || !NODE_BY_ID.has(startId)) return null;

  const openSet = new Set<string>([startId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const startNode = NODE_BY_ID.get(startId)!;
  const fScore = new Map<string, number>([[startId, dist2D(startNode.x, startNode.z, goal.x, goal.z)]]);

  while (openSet.size > 0) {
    let currentId = '';
    let lowestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        currentId = id;
      }
    }

    if (currentId === goalId) {
      const path: string[] = [currentId];
      let cur = currentId;
      while (cameFrom.has(cur)) {
        cur = cameFrom.get(cur)!;
        path.unshift(cur);
      }
      return path;
    }

    openSet.delete(currentId);
    const current = NODE_BY_ID.get(currentId);
    if (!current) continue;

    for (const neighborId of current.neighbors) {
      const neighbor = NODE_BY_ID.get(neighborId);
      if (!neighbor) continue;

      const tentativeG =
        (gScore.get(currentId) ?? Infinity) + dist2D(current.x, current.z, neighbor.x, neighbor.z);
      if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
        cameFrom.set(neighborId, currentId);
        gScore.set(neighborId, tentativeG);
        fScore.set(neighborId, tentativeG + dist2D(neighbor.x, neighbor.z, goal.x, goal.z));
        openSet.add(neighborId);
      }
    }
  }

  return null;
}

/**
 * Closest point on line segment AB to point P, plus distance.
 */
function distancePointToSegment(px: number, pz: number, a: GpsPoint, b: GpsPoint): { dist: number; t: number } {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return { dist: dist2D(px, pz, a.x, a.z), t: 0 };
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / lenSq));
  return { dist: dist2D(px, pz, a.x + t * dx, a.z + t * dz), t };
}

/**
 * Builds a complete road-following GPS route from player pose to destination.
 */
export function buildGpsRoute(
  from: GpsPoint,
  to: GpsPoint,
  destinationLabel?: string
): GpsRoute {
  // Avoid dead-end underpass stub node when routing across highway
  const exclude = new Set<string>(['hwy_center_under']);
  const startNode = findNearestGpsNode(from.x, from.z, exclude);
  const goalNode = findNearestGpsNode(to.x, to.z, exclude);

  const nodeIds = computeShortestNodePath(startNode.id, goalNode.id) ?? [startNode.id, goalNode.id];
  const rawWaypoints: GpsPoint[] = [{ x: from.x, z: from.z }];

  for (const id of nodeIds) {
    const n = NODE_BY_ID.get(id);
    if (!n) continue;
    const prev = rawWaypoints[rawWaypoints.length - 1];
    if (dist2D(prev.x, prev.z, n.x, n.z) > 2) {
      rawWaypoints.push({ x: n.x, z: n.z });
    }
  }

  const last = rawWaypoints[rawWaypoints.length - 1];
  if (dist2D(last.x, last.z, to.x, to.z) > 2) {
    rawWaypoints.push({ x: to.x, z: to.z });
  }

  let totalDistanceM = 0;
  let etaSeconds = 0;
  for (let i = 0; i < rawWaypoints.length - 1; i++) {
    const segLen = dist2D(rawWaypoints[i].x, rawWaypoints[i].z, rawWaypoints[i + 1].x, rawWaypoints[i + 1].z);
    totalDistanceM += segLen;
    etaSeconds += segLen / segmentCruiseSpeedMs(rawWaypoints[i], rawWaypoints[i + 1]);
  }

  const label = destinationLabel ?? getDistrictAt(to.x, to.z).name;
  const arrived = dist2D(from.x, from.z, to.x, to.z) <= 18;

  return {
    destination: { x: to.x, z: to.z },
    destinationLabel: label,
    nodeIds,
    waypoints: rawWaypoints,
    totalDistanceM: Math.round(totalDistanceM),
    remainingDistanceM: Math.round(totalDistanceM),
    etaSeconds: Math.round(etaSeconds),
    arrived,
  };
}

/**
 * Evaluates live progress along an existing GPS route.
 * Automatically recalculates the shortest path when the driver deviates > 48m off-route.
 */
export function updateGpsProgress(route: GpsRoute, playerPos: GpsPoint): GpsRoute {
  const distToDest = dist2D(playerPos.x, playerPos.z, route.destination.x, route.destination.z);
  if (distToDest <= 18) {
    return {
      ...route,
      remainingDistanceM: 0,
      etaSeconds: 0,
      arrived: true,
    };
  }

  // Find nearest segment along current route polyline
  let minDist = Infinity;
  let bestSegIdx = 0;
  let bestT = 0;

  for (let i = 0; i < route.waypoints.length - 1; i++) {
    const res = distancePointToSegment(playerPos.x, playerPos.z, route.waypoints[i], route.waypoints[i + 1]);
    if (res.dist < minDist) {
      minDist = res.dist;
      bestSegIdx = i;
      bestT = res.t;
    }
  }

  // Off-route deviation -> seamlessly recalculate from player's current position
  if (minDist > 48) {
    return buildGpsRoute(playerPos, route.destination, route.destinationLabel);
  }

  // Compute remaining distance & ETA from projected position on route forward to destination
  const a = route.waypoints[bestSegIdx];
  const b = route.waypoints[bestSegIdx + 1];
  const projX = a.x + bestT * (b.x - a.x);
  const projZ = a.z + bestT * (b.z - a.z);

  let remainingM = dist2D(projX, projZ, b.x, b.z);
  let etaSec = remainingM / segmentCruiseSpeedMs(a, b);
  for (let i = bestSegIdx + 1; i < route.waypoints.length - 1; i++) {
    const segLen = dist2D(route.waypoints[i].x, route.waypoints[i].z, route.waypoints[i + 1].x, route.waypoints[i + 1].z);
    remainingM += segLen;
    etaSec += segLen / segmentCruiseSpeedMs(route.waypoints[i], route.waypoints[i + 1]);
  }

  return {
    ...route,
    remainingDistanceM: Math.round(remainingM),
    etaSeconds: Math.round(etaSec),
    arrived: false,
  };
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

export function formatEta(seconds: number): string {
  if (seconds < 5) return 'Arriving';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}
