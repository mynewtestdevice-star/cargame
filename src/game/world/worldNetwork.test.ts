import assert from 'node:assert/strict';
import test from 'node:test';
import { CollisionWorld } from './collisionWorld';
import { generateWorldContent } from './worldContent';
import {
  DISTRICTS,
  FLYOVER_DEF,
  getChunkKey,
  getDistrictAt,
  getSurfaceHeightAt,
  getWorldMapData,
  GPS_NODES,
  isInWater,
  isOnAnyRoad,
  OPEN_WORLD_BOUNDS,
  ROUNDABOUTS,
  TUNNEL_DEF,
  WATER_BODIES,
} from './worldNetwork';

test('all 6 districts exist and spawn is in Downtown City on a road', () => {
  const ids = new Set(DISTRICTS.map((d) => d.id));
  assert.deepEqual(
    ids,
    new Set(['downtown', 'residential', 'highway', 'industrial', 'park', 'countryside'])
  );

  assert.equal(getDistrictAt(2.2, 10).id, 'downtown');
  assert.equal(isOnAnyRoad(2.2, 10), true);
  assert.equal(isInWater(2.2, 10), false);
  assert.equal(getSurfaceHeightAt(2.2, 10, 0).y, 0);

  // Every district center resolves back to its own district
  for (const d of DISTRICTS) {
    assert.equal(getDistrictAt(d.center.x, d.center.z).id, d.id);
  }
});

test('GPS node graph references only valid node IDs and spans all districts', () => {
  const nodeMap = new Map(GPS_NODES.map((n) => [n.id, n]));
  const representedDistricts = new Set<string>();

  for (const node of GPS_NODES) {
    representedDistricts.add(node.districtId);
    assert.ok(node.neighbors.length > 0, `GPS node ${node.id} should connect to at least one neighbor`);
    for (const neighborId of node.neighbors) {
      assert.ok(nodeMap.has(neighborId), `GPS node ${node.id} references missing neighbor ${neighborId}`);
    }
  }

  for (const d of DISTRICTS) {
    assert.ok(representedDistricts.has(d.id), `District ${d.id} has no GPS nodes`);
  }

  const mapData = getWorldMapData();
  assert.equal(mapData.districts.length, 6);
  assert.equal(mapData.roundabouts.length, 2);
  assert.equal(mapData.waterBodies.length, 2);
  assert.equal(getChunkKey(0, 0), '0,0');
  assert.equal(getChunkKey(-1, -1), '-1,-1');
});

test('Meridian Lake Bridge is drivable, dry, and continuous over water', () => {
  // Center of Meridian Lake
  const lake = WATER_BODIES.find((w) => w.id === 'meridian_lake')!;
  assert.equal(isInWater(lake.x, lake.z + 30), true);

  // Bridge deck across the lake along z = -46
  for (let x = 270; x <= 370; x += 20) {
    assert.equal(isOnAnyRoad(x, -46), true, `Bridge should cover x=${x}, z=-46`);
    assert.equal(isInWater(x, -46), false, `Bridge deck should not count as water at x=${x}`);
    assert.ok(getSurfaceHeightAt(x, -46, 0).y >= 0, `Bridge height should stay >= 0 at x=${x}`);
  }
});

test('two-level North Highway Flyover supports both underpass and elevated overpass deck', () => {
  // Underpass at ground level (driving north along Meridian Blvd)
  const under = getSurfaceHeightAt(0, FLYOVER_DEF.zCenter, 0);
  assert.equal(under.y, 0);
  assert.equal(under.onElevatedDeck, false);

  // Upper overpass deck (driving across the flyover)
  const over = getSurfaceHeightAt(0, FLYOVER_DEF.zCenter, FLYOVER_DEF.elevationY);
  assert.equal(over.y, FLYOVER_DEF.elevationY);
  assert.equal(over.onElevatedDeck, true);

  // Midpoint of West ramp (-152 -> -72) rises linearly to half elevation
  const midWest = getSurfaceHeightAt(-112, FLYOVER_DEF.zCenter, 2.7);
  assert.ok(Math.abs(midWest.y - FLYOVER_DEF.elevationY * 0.5) < 0.05);
  assert.equal(midWest.onElevatedDeck, true);

  // Midpoint of East ramp (72 -> 152) descends linearly to half elevation
  const midEast = getSurfaceHeightAt(112, FLYOVER_DEF.zCenter, 2.7);
  assert.ok(Math.abs(midEast.y - FLYOVER_DEF.elevationY * 0.5) < 0.05);
  assert.equal(midEast.onElevatedDeck, true);
});

test('North Ridge Tunnel is drivable at ground level and walls block lateral escape', () => {
  const midX = (TUNNEL_DEF.xMin + TUNNEL_DEF.xMax) * 0.5;
  assert.equal(isOnAnyRoad(midX, TUNNEL_DEF.zCenter), true);
  assert.equal(getSurfaceHeightAt(midX, TUNNEL_DEF.zCenter, 0).y, 0);

  const collision = new CollisionWorld();
  const res = collision.resolve(midX, TUNNEL_DEF.zCenter + TUNNEL_DEF.halfWidth - 0.1, 0, 12, 1.25, 0, 0);
  assert.equal(res.collided, true);
  assert.ok(res.z < TUNNEL_DEF.zCenter + TUNNEL_DEF.halfWidth - 0.5);
});

test('generated world content populates all districts cleanly without blocking roads or spawn', () => {
  const content = generateWorldContent();

  // Verify rich variety of districts & archetypes
  const archetypes = new Set(content.buildings.map((b) => b.archetype));
  for (const expected of [
    'tower',
    'midrise',
    'hotel',
    'shop',
    'restaurant',
    'house',
    'apartment',
    'warehouse',
    'factory',
    'gas_station',
    'gazebo',
  ]) {
    assert.ok(archetypes.has(expected as any), `Expected building archetype "${expected}" to be generated`);
  }

  assert.ok(content.trees.length > 200, 'Expected lush forest & park trees');
  assert.ok(content.parkingLots.length >= 4, 'Expected parking lots in industrial district');

  // Spawn area must be completely clear
  const spawnWorld = new CollisionWorld(content);
  const spawnCheck = spawnWorld.resolve(2.2, 10, 0, 0, 1.25, 0, 0);
  assert.equal(spawnCheck.collided, false);

  // No building center or corner should sit on a drivable road or roundabout lane
  for (const b of content.buildings) {
    assert.equal(
      isOnAnyRoad(b.x, b.z, 0.2),
      false,
      `Building ${b.id} (${b.archetype}) overlaps road at (${b.x.toFixed(1)}, ${b.z.toFixed(1)})`
    );
  }

  // Roundabout centers are free of roads, outer rings are drivable
  for (const rb of ROUNDABOUTS) {
    assert.equal(isOnAnyRoad(rb.x, rb.z), false);
    const ringR = (rb.innerRadius + rb.outerRadius) * 0.5;
    assert.equal(isOnAnyRoad(rb.x + ringR, rb.z), true);
  }
});

test('CollisionWorld enforces expanded bounds, water shoreline, roundabout islands, and flyover guardrails', () => {
  const content = generateWorldContent();
  const world = new CollisionWorld(content);

  assert.equal(world.bounds.minX, OPEN_WORLD_BOUNDS.minX);
  assert.equal(world.bounds.maxX, OPEN_WORLD_BOUNDS.maxX);
  assert.equal(world.bounds.minZ, OPEN_WORLD_BOUNDS.minZ);
  assert.equal(world.bounds.maxZ, OPEN_WORLD_BOUNDS.maxZ);

  // Meridian Lake shoreline pushback (off bridge)
  const lakeHit = world.resolve(320, -20, 0, 10, 1.25, 0, 0);
  assert.equal(lakeHit.collided, true);

  // Roundabout central monument island blocks driving through middle
  const rb = ROUNDABOUTS[0];
  const rbHit = world.resolve(rb.x, rb.z + rb.innerRadius - 0.5, 0, -5, 1.25, 0, 0);
  assert.equal(rbHit.collided, true);

  // Elevated flyover guardrail keeps vehicle on upper deck
  const deckGuard = world.resolve(
    0,
    FLYOVER_DEF.zCenter + FLYOVER_DEF.halfWidth - 0.4,
    0,
    8,
    1.25,
    0,
    FLYOVER_DEF.elevationY
  );
  assert.equal(deckGuard.collided, true);
  assert.equal(deckGuard.groundY, FLYOVER_DEF.elevationY);
  assert.ok(deckGuard.z < FLYOVER_DEF.zCenter + FLYOVER_DEF.halfWidth - 1.5);
});
