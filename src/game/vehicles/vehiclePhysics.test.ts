import test from 'node:test';
import assert from 'node:assert/strict';
import { MERIDIAN_GT_PROFILE } from './vehicleConfig';
import { VehiclePhysics } from './vehiclePhysics';

const SPAWN = { x: 2.2, y: 0, z: 10, headingRad: 0 };

function stepMany(
  physics: VehiclePhysics,
  seconds: number,
  input: { throttle: number; brake: number; steering: number; handbrake: boolean },
  stepDt = 1 / 60
) {
  const steps = Math.round(seconds / stepDt);
  for (let i = 0; i < steps; i++) {
    physics.step(stepDt, input);
  }
}

test('accelerating with throttle moves vehicle forward (-Z), shifts to D, and spins wheels forward', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(phys, 2.5, { throttle: 1, brake: 0, steering: 0, handbrake: false });

  assert.equal(phys.state.gear, 'D');
  assert.ok(phys.state.z < SPAWN.z - 10, `expected car to advance forward along -Z, got z=${phys.state.z}`);
  assert.ok(phys.state.forwardSpeedMs > 12, `expected speed > 12 m/s, got ${phys.state.forwardSpeedMs}`);
  assert.ok(phys.state.wheelSpinRad < -20, 'forward motion must spin wheels with negative rotation.x');
  assert.ok(phys.state.rpm > MERIDIAN_GT_PROFILE.transmission.idleRpm);
});

test('braking slows vehicle smoothly and activates brake light flag', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(phys, 2.2, { throttle: 1, brake: 0, steering: 0, handbrake: false });
  const speedBeforeBrake = phys.state.forwardSpeedMs;

  stepMany(phys, 0.8, { throttle: 0, brake: 1, steering: 0, handbrake: false });
  assert.equal(phys.state.isBraking, true);
  assert.ok(phys.state.forwardSpeedMs < speedBeforeBrake - 5);
  assert.ok(phys.state.forwardSpeedMs >= 0, 'braking from speed should not instantly teleport backward');
});

test('holding brake/reverse from rest engages R gear and moves backward (+Z)', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(phys, 1.5, { throttle: 0, brake: 1, steering: 0, handbrake: false });

  assert.equal(phys.state.gear, 'R');
  assert.equal(phys.state.isReversing, true);
  assert.ok(phys.state.z > SPAWN.z + 2, `expected car to reverse along +Z, got z=${phys.state.z}`);
  assert.ok(phys.state.wheelSpinRad > 0, 'reverse motion must spin wheels with positive rotation.x');
});

test('steering left turns heading positive and visibly pivots front wheels left', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(phys, 1.4, { throttle: 0.8, brake: 0, steering: -1, handbrake: false });

  assert.ok(phys.state.steerAngleRad > 0.1, 'left turn must pivot front wheels positive Y');
  assert.ok(phys.state.headingRad > 0.1, 'left turn while driving forward must increase heading CCW');
  assert.ok(phys.state.x < SPAWN.x - 1, 'car must steer toward -X (left)');
});

test('speed-dependent steering reduces max steering angle at high speeds', () => {
  const lowPhys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(lowPhys, 0.6, { throttle: 0.3, brake: 0, steering: -1, handbrake: false });

  const highPhys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(highPhys, 6.0, { throttle: 1, brake: 0, steering: 0, handbrake: false });
  stepMany(highPhys, 0.5, { throttle: 1, brake: 0, steering: -1, handbrake: false });

  assert.ok(
    Math.abs(highPhys.state.steerAngleRad) < Math.abs(lowPhys.state.steerAngleRad),
    `expected smaller high-speed steer angle (${highPhys.state.steerAngleRad}) than low-speed (${lowPhys.state.steerAngleRad})`
  );
});

test('handbrake triggers braking/slip behavior while turning at speed', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(phys, 2.4, { throttle: 1, brake: 0, steering: 0, handbrake: false });
  const beforeSpeed = phys.state.forwardSpeedMs;

  stepMany(phys, 0.45, { throttle: 0.2, brake: 0, steering: 1, handbrake: true });
  assert.equal(phys.state.isHandbraking, true);
  assert.equal(phys.state.isBraking, true);
  assert.ok(phys.state.forwardSpeedMs < beforeSpeed);
  assert.ok(phys.state.slipRatio > 0.3, 'expected tire slip ratio > 0.3 during handbrake drift');
});

test('reset restores car pose, zero speed, and P gear cleanly', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(phys, 2.0, { throttle: 1, brake: 0, steering: -1, handbrake: false });
  phys.reset();

  assert.equal(phys.state.x, SPAWN.x);
  assert.equal(phys.state.z, SPAWN.z);
  assert.equal(phys.state.headingRad, SPAWN.headingRad);
  assert.equal(phys.state.forwardSpeedMs, 0);
  assert.equal(phys.state.steerAngleRad, 0);
  assert.equal(phys.state.gear, 'P');
});

test('automatic transmission upshifts beyond first gear under sustained acceleration', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  stepMany(phys, 4.5, { throttle: 1, brake: 0, steering: 0, handbrake: false });

  assert.equal(phys.state.gear, 'D');
  assert.ok(phys.state.forwardGearIndex >= 2, `expected upshift to >= D2, got D${phys.state.forwardGearIndex}`);
});

test('fuel consumes under throttle, cuts engine when empty, and restores on refuel', () => {
  const phys = new VehiclePhysics(MERIDIAN_GT_PROFILE, SPAWN);
  assert.equal(phys.state.fuelLevel, 100);
  assert.equal(phys.state.engineOn, true);

  stepMany(phys, 4.0, { throttle: 1, brake: 0, steering: 0, handbrake: false });
  assert.ok(phys.state.fuelLevel < 100, 'fuel must decrease during driving');

  phys.setFuelLevel(0.05);
  stepMany(phys, 1.0, { throttle: 1, brake: 0, steering: 0, handbrake: false });
  assert.equal(phys.state.fuelLevel, 0);
  assert.equal(phys.state.engineOn, false);

  phys.refuel(50);
  assert.ok(phys.state.fuelLevel >= 49.9);
  assert.equal(phys.state.engineOn, true);
});

