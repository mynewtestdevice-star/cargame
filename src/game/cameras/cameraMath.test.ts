import test from 'node:test';
import assert from 'node:assert/strict';
import {
  avoidCameraObstacles,
  CAMERA_PRESET_ORDER,
  CAMERA_PRESETS,
  CINEMATIC_SHOTS,
  clampHeadLook,
  computeChaseDynamicParams,
  computeCinematicShot,
  computeResponsiveCameraParams,
  dampVector3Components,
  HEAD_LOOK_LIMITS,
} from './cameraMath';

test('landscape desktop keeps base FOV and follow distance', () => {
  const res = computeResponsiveCameraParams(50, 1440 / 900);
  assert.equal(res.fov, 50);
  assert.equal(res.distanceMultiplier, 1);
});

test('portrait mobile widens FOV and pulls camera back slightly', () => {
  const res = computeResponsiveCameraParams(50, 390 / 844);
  assert.ok(res.fov > 58, `expected widened FOV on portrait screen, got ${res.fov}`);
  assert.ok(res.distanceMultiplier > 1.15, `expected increased distance multiplier, got ${res.distanceMultiplier}`);
});

test('camera damping converges monotonically toward target', () => {
  const start = { x: 0, y: 2, z: 10 };
  const goal = { x: 4, y: 2, z: 6 };
  const step1 = dampVector3Components(start, goal, 6, 0.05);
  const step2 = dampVector3Components(step1, goal, 6, 0.05);
  assert.ok(step1.x > start.x && step1.x < goal.x);
  assert.ok(step2.x > step1.x && step2.x < goal.x);
  assert.ok(step2.z < step1.z && step2.z > goal.z);
});

test('all five simulator camera modes are registered in preset order', () => {
  assert.deepEqual([...CAMERA_PRESET_ORDER], ['chase', 'cockpit', 'cinematic', 'low', 'overhead']);
  for (const id of CAMERA_PRESET_ORDER) {
    assert.ok(CAMERA_PRESETS[id], `missing preset definition for ${id}`);
  }
});

test('chase camera sits behind vehicle (+Z) looking forward (-Z)', () => {
  assert.ok(CAMERA_PRESETS.chase.offset.z > 0);
  assert.ok(CAMERA_PRESETS.chase.lookOffset.z < 0);
});

test('cockpit camera sits at left-hand driver eye level looking forward', () => {
  const cockpit = CAMERA_PRESETS.cockpit;
  assert.ok(cockpit.offset.x < 0, 'expected left-hand-drive eye offset');
  assert.ok(cockpit.offset.y > 0.95 && cockpit.offset.y < 1.25, 'expected realistic eye height');
  assert.ok(cockpit.lookOffset.z < cockpit.offset.z, 'expected cockpit to look forward (-Z)');
});

test('chase dynamic response increases distance and FOV with speed and tucks on braking', () => {
  const slow = computeChaseDynamicParams({
    forwardSpeedMs: 0,
    lateralSpeedMs: 0,
    yawRateRad: 0,
    slipRatio: 0,
    pitchRad: 0,
    rollRad: 0,
    heaveM: 0,
    isBraking: false,
    throttleActive: false,
  });
  const fastAccel = computeChaseDynamicParams({
    forwardSpeedMs: 45,
    lateralSpeedMs: 0,
    yawRateRad: 0,
    slipRatio: 0,
    pitchRad: -0.02,
    rollRad: 0,
    heaveM: 0,
    isBraking: false,
    throttleActive: true,
  });
  const fastBrake = computeChaseDynamicParams({
    forwardSpeedMs: 45,
    lateralSpeedMs: 0,
    yawRateRad: 0,
    slipRatio: 0,
    pitchRad: 0.03,
    rollRad: 0,
    heaveM: 0,
    isBraking: true,
    throttleActive: false,
  });
  assert.ok(fastAccel.extraDistanceM > slow.extraDistanceM + 1.5);
  assert.ok(fastAccel.fovOffsetDeg > slow.fovOffsetDeg + 5);
  assert.ok(fastBrake.extraDistanceM < fastAccel.extraDistanceM);
});

test('cinematic camera transitions continuously across shot boundaries without jumping', () => {
  const boundary = CINEMATIC_SHOTS[0].durationSec;
  const justBefore = computeCinematicShot(boundary - 0.02);
  const justAfter = computeCinematicShot(boundary + 0.02);
  const jumpDist = Math.hypot(
    justAfter.offset.x - justBefore.offset.x,
    justAfter.offset.y - justBefore.offset.y,
    justAfter.offset.z - justBefore.offset.z
  );
  assert.ok(jumpDist < 0.35, `expected smooth blend across boundary, got jump ${jumpDist}`);
});

test('cockpit head-look clamps yaw and pitch to comfortable driver limits', () => {
  const clamped = clampHeadLook(5, -3);
  assert.equal(clamped.yawRad, HEAD_LOOK_LIMITS.maxYawRad);
  assert.equal(clamped.pitchRad, HEAD_LOOK_LIMITS.minPitchRad);
  const up = clampHeadLook(-5, 3);
  assert.equal(up.yawRad, -HEAD_LOOK_LIMITS.maxYawRad);
  assert.equal(up.pitchRad, HEAD_LOOK_LIMITS.maxPitchRad);
});

test('avoidCameraObstacles pulls exterior camera outside building wall and above ground', () => {
  const obstacles = {
    buildings: [{ minX: 5, maxX: 15, minZ: -5, maxZ: 5 }],
    cylinders: [{ x: -4, z: 0, radius: 0.4 }],
  };

  // Ray straight into building at x=5..15
  const hitWall = avoidCameraObstacles(
    { x: 0, y: 1.5, z: 0 },
    { x: 10, y: 2.0, z: 0 },
    obstacles,
    0.6
  );
  assert.ok(hitWall.x < 5, `expected camera stopped before building wall x=5, got ${hitWall.x}`);

  // Ray into clear space remains untouched (but height clamped >= minGroundY)
  const clear = avoidCameraObstacles(
    { x: 0, y: 1.5, z: 0 },
    { x: 0, y: 0.1, z: 8 },
    obstacles,
    0.6
  );
  assert.equal(clear.x, 0);
  assert.equal(clear.z, 8);
  assert.equal(clear.y, 0.6);

  // Ray crossing streetlight pole cylinder at (-4, 0) stops before pole
  const hitPole = avoidCameraObstacles(
    { x: 0, y: 1.5, z: 0 },
    { x: -8, y: 2.0, z: 0 },
    obstacles,
    0.6
  );
  assert.ok(hitPole.x > -4, `expected camera pulled ahead of pole at x=-4, got ${hitPole.x}`);
});
