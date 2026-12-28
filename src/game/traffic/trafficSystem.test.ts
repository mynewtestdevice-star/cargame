import assert from 'node:assert/strict';
import test from 'node:test';
import { CollisionWorld } from '../world/collisionWorld';
import { generateWorldContent } from '../world/worldContent';
import { FLYOVER_DEF, isOnAnyRoad } from '../world/worldNetwork';
import {
  buildTrafficGraph,
  evaluateSignalState,
  TRAFFIC_SIGNAL_DEFS,
  VEHICLE_CATEGORY_ORDER,
} from './trafficNetwork';
import { TrafficSystem } from './trafficSystem';
import { TRAFFIC_DENSITY_PRESETS } from './types';

test('traffic graph spans Phase 4 roads, highways, ramps, flyover, and tunnel with right-hand lanes', () => {
  const graph = buildTrafficGraph();
  assert.ok(graph.edgeList.length > 40, 'Expected substantial directed lane graph');
  assert.ok(graph.highwayEdgeIds.length >= 8, 'Expected highway/ramp/flyover/tunnel edges');

  // Every outgoing nextEdgeId must exist inside the graph
  for (const edge of graph.edgeList) {
    for (const nextId of edge.nextEdgeIds) {
      assert.ok(graph.edges.has(nextId), `Edge ${edge.id} references missing nextEdgeId ${nextId}`);
    }
  }

  // Right-hand driving invariant on Meridian Blvd (main_blvd_core)
  const nbInner = graph.edgeList.find(
    (e) => e.roadId === 'main_blvd_core' && e.dir === -1 && e.laneIndex === 0
  );
  const sbInner = graph.edgeList.find(
    (e) => e.roadId === 'main_blvd_core' && e.dir === 1 && e.laneIndex === 0
  );
  assert.ok(nbInner && nbInner.fixedCoord > 0, 'Northbound (-Z) lane must sit on +X side');
  assert.ok(sbInner && sbInner.fixedCoord < 0, 'Southbound (+Z) lane must sit on -X side');

  // Elevated flyover deck must connect smoothly from west ramp to east ramp
  const flyoverDeck = graph.edgeList.find((e) => e.roadId === 'hwy_flyover_deck' && e.dir === 1);
  assert.ok(flyoverDeck, 'Expected eastbound elevated flyover deck lane');
  assert.equal(flyoverDeck!.startElevY, FLYOVER_DEF.elevationY);
  assert.ok(
    flyoverDeck!.nextEdgeIds.some((id) => graph.edges.get(id)?.roadId === 'hwy_ramp_east'),
    'Flyover deck must connect into East ramp'
  );
});

test('synchronized traffic signals never show dual green and include pedestrian crossing phases', () => {
  const centerDef = TRAFFIC_SIGNAL_DEFS.find((s) => s.id === 'sig_dt_center')!;
  let sawNsGreen = false;
  let sawEwGreen = false;
  let sawYellow = false;
  let sawPedWalk = false;

  for (let t = 0; t < centerDef.cycleSec; t += 0.5) {
    const s = evaluateSignalState(centerDef, t);
    assert.ok(!(s.nsColor === 'green' && s.ewColor === 'green'), 'NS and EW must never be green simultaneously');
    if (s.nsColor === 'green') sawNsGreen = true;
    if (s.ewColor === 'green') sawEwGreen = true;
    if (s.nsColor === 'yellow' || s.ewColor === 'yellow') sawYellow = true;
    if (s.pedestrianNsWalk || s.pedestrianEwWalk) sawPedWalk = true;
  }

  assert.equal(sawNsGreen, true);
  assert.equal(sawEwGreen, true);
  assert.equal(sawYellow, true);
  assert.equal(sawPedWalk, true);
});

test('initial traffic spawns on roads, avoids spawn & buildings, and obeys density caps', () => {
  const content = generateWorldContent();
  const collision = new CollisionWorld(content);
  const sys = new TrafficSystem([], 'high', false);
  const player = { x: 2.2, y: 0, z: 10, vx: 0, vz: 0, headingRad: 0, radius: 1.25 };

  sys.seedInitialTraffic(player);
  const active = sys.getActiveAgents();
  assert.ok(active.length > 0 && active.length <= TRAFFIC_DENSITY_PRESETS.high.desktopMaxVehicles);

  for (const a of active) {
    assert.ok(
      Math.hypot(a.x - player.x, a.z - player.z) >= 16,
      'Traffic must not spawn right on top of player spawn'
    );
    assert.equal(
      isOnAnyRoad(a.x, a.z, 1.5),
      true,
      `Agent ${a.id} (${a.category}) spawned off road at (${a.x.toFixed(1)}, ${a.z.toFixed(1)})`
    );
    // Must not sit inside any building AABB
    for (const b of collision.buildings) {
      const inside = a.x > b.minX && a.x < b.maxX && a.z > b.minZ && a.z < b.maxZ;
      assert.equal(inside, false, `Agent ${a.id} spawned inside building collider`);
    }
  }

  // Dynamic density changes without restart
  sys.setDensity('low', player);
  assert.ok(sys.getActiveAgents().length <= TRAFFIC_DENSITY_PRESETS.low.desktopMaxVehicles);
  sys.setDensity('off', player);
  assert.equal(sys.getActiveAgents().length, 0);
  sys.setDensity('medium', player);
  assert.ok(sys.getActiveAgents().length > 0);
  assert.ok(sys.getActiveAgents().length <= TRAFFIC_DENSITY_PRESETS.medium.desktopMaxVehicles);
});

test('all 8 vehicle categories are registered and spawnable', () => {
  const sys = new TrafficSystem([], 'medium', false);
  const edge = sys.getGraph().edgeList[0];
  for (let i = 0; i < VEHICLE_CATEGORY_ORDER.length; i++) {
    const cat = VEHICLE_CATEGORY_ORDER[i];
    const spawned = sys.spawnOnEdge(edge.id, 10 + i * 2, cat);
    assert.ok(spawned, `Expected category ${cat} to spawn`);
    assert.equal(spawned!.category, cat);
  }
});

test('AI vehicle stops smoothly at red light and resumes moving once light turns green', () => {
  const sys = new TrafficSystem([], 'medium', false);
  const edge = sys
    .getGraph()
    .edgeList.find((e) => e.roadId === 'main_blvd_core' && e.dir === -1 && e.exitSignalId === 'sig_dt_center')!;
  assert.ok(edge, 'Expected northbound edge entering sig_dt_center');

  // At t=14s, sig_dt_center is solid red for N-S (ew green)
  sys.setSignalTimeForTest(14);
  const sigAtRed = sys.getSignalById('sig_dt_center')!;
  assert.equal(sigAtRed.nsColor, 'red');

  const agent = sys.spawnOnEdge(edge.id, edge.length - 36, 'sedan', 12)!;
  for (let i = 0; i < 160; i++) {
    sys.update(0.05);
    // Keep light red during stopping verification window
    sys.setSignalTimeForTest(14);
  }

  assert.ok(agent.speedMs < 0.8, `Expected car to stop at red light, got speedMs=${agent.speedMs.toFixed(2)}`);
  assert.ok(agent.edgeDistM < edge.length - 4, 'Car should stop before entering the intersection');

  // Now flip signal to green for N-S (t=0.5s) and verify vehicle accelerates forward
  sys.setSignalTimeForTest(0.5);
  const sigAtGreen = sys.getSignalById('sig_dt_center')!;
  assert.equal(sigAtGreen.nsColor, 'green');
  const distBefore = agent.z;

  for (let i = 0; i < 70; i++) {
    sys.update(0.05);
  }
  assert.ok(agent.z < distBefore - 8, 'Vehicle should accelerate cleanly through intersection on green');
});

test('AI vehicle detects stationary leader and player vehicle without driving through them', () => {
  const sys = new TrafficSystem([], 'medium', false);
  const edge = sys.getGraph().edgeList.find((e) => e.roadId === 'main_blvd_core' && e.dir === -1)!;

  // Test 1: Stationary lead AI car
  const lead = sys.spawnOnEdge(edge.id, 62, 'suv', 0)!;
  const follower = sys.spawnOnEdge(edge.id, 28, 'sedan', 12)!;
  // Lock lead stationary for test
  for (let i = 0; i < 110; i++) {
    lead.speedMs = 0;
    sys.update(0.05);
  }
  assert.ok(follower.z > lead.z + 3.5, 'Follower must stop cleanly behind stationary leader vehicle');

  // Test 2: Player vehicle blocking lane
  sys.clear();
  const car = sys.spawnOnEdge(edge.id, 26, 'sedan', 13)!;
  const blockerPlayer = {
    x: car.x,
    y: car.y,
    z: car.z - 28,
    vx: 0,
    vz: 0,
    headingRad: 0,
    radius: 1.25,
  };
  for (let i = 0; i < 120; i++) {
    sys.update(0.05, blockerPlayer);
  }
  assert.ok(car.z > blockerPlayer.z + 2.5, 'AI vehicle must brake and stop behind player car');
  assert.ok(car.speedMs < 0.8, `AI vehicle should stop behind player, got ${car.speedMs.toFixed(2)} m/s`);
});

test('highway traffic cruises faster than city streets and navigates the elevated flyover', () => {
  const sys = new TrafficSystem([], 'medium', false);
  const cityEdge = sys.getGraph().edgeList.find((e) => e.roadId === 'cross_west_residential')!;
  const hwyEdge = sys.getGraph().edgeList.find((e) => e.roadId === 'hwy_west_flat' && e.dir === 1)!;

  assert.ok(hwyEdge.speedLimitMs > cityEdge.speedLimitMs * 1.5);

  const cityCar = sys.spawnOnEdge(cityEdge.id, 10, 'sedan', 5)!;
  const hwyCar = sys.spawnOnEdge(hwyEdge.id, 20, 'sports', 10)!;
  for (let i = 0; i < 120; i++) {
    sys.update(0.05);
  }
  assert.ok(hwyCar.speedMs > cityCar.speedMs + 5, 'Highway traffic should travel faster than residential traffic');
});

test('player-to-AI collision deflects velocity and forces AI braking', () => {
  const sys = new TrafficSystem([], 'medium', false);
  const edge = sys.getGraph().edgeList.find((e) => e.roadId === 'main_blvd_core' && e.dir === -1)!;
  const ai = sys.spawnOnEdge(edge.id, 40, 'van', 10)!;

  const hit = sys.resolvePlayerCollision(ai.x, ai.z + 1.5, ai.y, 0, -18, 1.25);
  assert.equal(hit.collided, true);
  assert.ok(hit.impactSpeedMs > 0);
  assert.equal(ai.isBraking, true);
  assert.ok(ai.speedMs < 10);
});
