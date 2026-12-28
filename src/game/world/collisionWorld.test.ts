import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from './collisionWorld';
import { ROAD_CONFIG } from './roadLayout';

test('roadway has groundY=0 and raised sidewalks have groundY=0.16', () => {
  const world = new CollisionWorld();
  assert.equal(world.groundHeightAt(2.2, 10).y, 0);
  assert.equal(world.groundHeightAt(2.2, 10).onSidewalk, false);
  assert.equal(world.groundHeightAt(11.0, 10).y, ROAD_CONFIG.sidewalkHeight);
  assert.equal(world.groundHeightAt(11.0, 10).onSidewalk, true);
});

test('car cannot pass through solid building colliders', () => {
  const world = new CollisionWorld();
  const sampleBuilding = world.buildings[0];
  const centerX = (sampleBuilding.minX + sampleBuilding.maxX) * 0.5;
  const centerZ = (sampleBuilding.minZ + sampleBuilding.maxZ) * 0.5;

  const res = world.resolve(centerX, centerZ, 15, 0, 1.0, 0);
  assert.equal(res.collided, true);
  const inside =
    res.x > sampleBuilding.minX &&
    res.x < sampleBuilding.maxX &&
    res.z > sampleBuilding.minZ &&
    res.z < sampleBuilding.maxZ;
  assert.equal(inside, false, 'resolver must eject vehicle cleanly outside building AABB');
});

test('world perimeter keeps vehicle safely constrained inside bounds', () => {
  const world = new CollisionWorld();
  const resNorth = world.resolve(2.2, -999, 0, -30, 1.0, 0);
  assert.equal(resNorth.collided, true);
  assert.ok(resNorth.z >= world.bounds.minZ + 1.0);
  assert.ok(resNorth.vz >= 0, 'north wall impact must reflect or halt negative Z velocity');
});
