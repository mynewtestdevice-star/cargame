import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGpsRoute,
  computeShortestNodePath,
  formatDistance,
  formatEta,
  GAS_STATIONS,
  getNearbyGasStation,
  updateGpsProgress,
} from './gpsRouter';
import { GPS_NODES } from '../world/worldNetwork';

test('computeShortestNodePath finds valid connected path between Downtown and Park Loop', () => {
  const path = computeShortestNodePath('dt_center', 'park_loop');
  assert.ok(path && path.length >= 2);
  assert.equal(path[0], 'dt_center');
  assert.equal(path[path.length - 1], 'park_loop');

  // Verify every consecutive step is actually a neighbor in GPS_NODES
  const byId = new Map(GPS_NODES.map((n) => [n.id, n]));
  for (let i = 0; i < path.length - 1; i++) {
    const cur = byId.get(path[i])!;
    assert.ok(cur.neighbors.includes(path[i + 1]), `Expected ${path[i]} -> ${path[i + 1]} edge`);
  }
});

test('buildGpsRoute computes realistic distance and ETA along road graph', () => {
  const route = buildGpsRoute({ x: 2.2, z: 10 }, { x: 320, z: -46 }, 'Meridian Lake Bridge');
  assert.ok(route.waypoints.length >= 3);
  assert.ok(route.totalDistanceM > 280 && route.totalDistanceM < 650);
  assert.ok(route.etaSeconds > 10 && route.etaSeconds < 90);
  assert.equal(route.arrived, false);
  assert.equal(route.destinationLabel, 'Meridian Lake Bridge');
});

test('updateGpsProgress decreases remaining distance and detects arrival', () => {
  const dest = { x: 266, z: -46 };
  const route = buildGpsRoute({ x: 0, z: -46 }, dest, 'Bridge Approach');
  const midway = updateGpsProgress(route, { x: 140, z: -46 });
  assert.ok(midway.remainingDistanceM < route.totalDistanceM);
  assert.equal(midway.arrived, false);

  const arrived = updateGpsProgress(midway, { x: 262, z: -46 });
  assert.equal(arrived.arrived, true);
  assert.equal(arrived.remainingDistanceM, 0);
});

test('updateGpsProgress recalculates route when player leaves path by >48m', () => {
  const route = buildGpsRoute({ x: 0, z: -46 }, { x: 455, z: -46 }, 'Park Loop');
  const offRoute = updateGpsProgress(route, { x: -160, z: -180 });
  // Waypoint start should now reflect the recalculated position at (-160, -180)
  assert.equal(offRoute.waypoints[0].x, -160);
  assert.equal(offRoute.waypoints[0].z, -180);
  assert.ok(offRoute.remainingDistanceM > route.totalDistanceM);
});

test('getNearbyGasStation detects both Harbor and Crestview refueling zones', () => {
  assert.equal(getNearbyGasStation(0, 0), null);
  for (const gs of GAS_STATIONS) {
    assert.equal(getNearbyGasStation(gs.x + 5, gs.z - 5)?.id, gs.id);
    assert.equal(getNearbyGasStation(gs.x + gs.radiusM + 10, gs.z), null);
  }
});

test('formatDistance and formatEta produce clean readable strings', () => {
  assert.equal(formatDistance(420), '420 m');
  assert.equal(formatDistance(1600), '1.6 km');
  assert.equal(formatEta(2), 'Arriving');
  assert.equal(formatEta(35), '35s');
  assert.equal(formatEta(75), '1m 15s');
});
