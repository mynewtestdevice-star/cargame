import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateBuildingLots,
  generateStreetlightPlacements,
  generateTreePlacements,
  isOnRoadway,
  MAIN_LANE_CENTERS,
  ROAD_CONFIG,
} from './roadLayout';

test('hero vehicle spawn sits cleanly inside the northbound inner lane', () => {
  assert.equal(ROAD_CONFIG.heroSpawnX, MAIN_LANE_CENTERS.northboundInner);
  assert.equal(isOnRoadway(ROAD_CONFIG.heroSpawnX, ROAD_CONFIG.heroSpawnZ), true);
});

test('no building overlaps the main or cross roadway', () => {
  const lots = generateBuildingLots();
  assert.ok(lots.length > 20, 'expected substantial city skyline lots');

  for (const lot of lots) {
    const halfW = lot.width * 0.5;
    const halfD = lot.depth * 0.5;
    // Sample lot corners + center against roadway
    const samples = [
      [lot.x, lot.z],
      [lot.x - halfW, lot.z - halfD],
      [lot.x + halfW, lot.z - halfD],
      [lot.x - halfW, lot.z + halfD],
      [lot.x + halfW, lot.z + halfD],
    ];
    for (const [sx, sz] of samples) {
      assert.equal(
        isOnRoadway(sx, sz),
        false,
        `building at (${lot.x.toFixed(1)}, ${lot.z.toFixed(1)}) overlaps road at (${sx.toFixed(1)}, ${sz.toFixed(1)})`
      );
    }
  }
});

test('no streetlight or tree spawns inside the drivable roadway', () => {
  for (const lamp of generateStreetlightPlacements()) {
    assert.equal(isOnRoadway(lamp.x, lamp.z), false, `streetlight at (${lamp.x}, ${lamp.z}) is on roadway`);
  }
  for (const tree of generateTreePlacements()) {
    assert.equal(isOnRoadway(tree.x, tree.z), false, `tree at (${tree.x}, ${tree.z}) is on roadway`);
  }
});
