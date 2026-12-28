import assert from 'node:assert/strict';
import test from 'node:test';
import { InputManager } from './inputManager';
import {
  computeWheelSteering,
  DEFAULT_MOBILE_SETTINGS,
  normalizeMobileSettings,
} from './mobileSettings';
import { MultiTouchTracker } from './multiTouchTracker';

test('multi-touch tracker supports simultaneous steering, throttle, brake, and handbrake', () => {
  const tracker = new MultiTouchTracker();

  tracker.pointerDown(1, 'left');
  tracker.pointerDown(2, 'throttle');
  assert.deepEqual(tracker.getVehicleInput(), {
    throttle: 1,
    brake: 0,
    steering: -1,
    handbrake: false,
  });

  // Releasing steering pointer leaves throttle smoothly held
  tracker.pointerRelease(1);
  assert.deepEqual(tracker.getVehicleInput(), {
    throttle: 1,
    brake: 0,
    steering: 0,
    handbrake: false,
  });

  // Simultaneous right steer + handbrake + brake
  tracker.pointerDown(3, 'right');
  tracker.pointerDown(4, 'handbrake');
  tracker.pointerDown(5, 'brake');
  assert.deepEqual(tracker.getVehicleInput(), {
    throttle: 1,
    brake: 1,
    steering: 1,
    handbrake: true,
  });

  // Canceling brake & throttle leaves steer + handbrake intact
  tracker.pointerRelease(2);
  tracker.pointerRelease(5);
  assert.deepEqual(tracker.getVehicleInput(), {
    throttle: 0,
    brake: 0,
    steering: 1,
    handbrake: true,
  });

  // Opposing left + right cancels cleanly to straight
  tracker.pointerDown(6, 'left');
  assert.equal(tracker.getVehicleInput().steering, 0);

  // clearAll guarantees zero stuck pointers after blur/interruption
  tracker.clearAll();
  assert.equal(tracker.getActivePointerCount(), 0);
  assert.deepEqual(tracker.getVehicleInput(), {
    throttle: 0,
    brake: 0,
    steering: 0,
    handbrake: false,
  });
});

test('virtual steering wheel tracks pointer ID independently and resets smoothly on lift', () => {
  const tracker = new MultiTouchTracker();

  tracker.pointerDown(10, 'wheel');
  tracker.pointerDown(11, 'throttle');
  tracker.updateWheel(10, 0.65);

  assert.equal(tracker.getVehicleInput().throttle, 1);
  assert.ok(Math.abs(tracker.getVehicleInput().steering - 0.65) < 0.001);

  // Stray pointer ID cannot hijack wheel
  tracker.updateWheel(99, -1);
  assert.ok(Math.abs(tracker.getVehicleInput().steering - 0.65) < 0.001);

  // Lifting wheel returns steering cleanly to 0 while throttle stays held
  tracker.pointerRelease(10);
  assert.equal(tracker.getVehicleInput().steering, 0);
  assert.equal(tracker.getVehicleInput().throttle, 1);
});

test('computeWheelSteering applies deadzone and clamps within [-1, 1]', () => {
  assert.equal(computeWheelSteering(0, 60), 0);
  assert.equal(computeWheelSteering(3, 60), 0); // inside 8% deadzone
  assert.equal(computeWheelSteering(-100, 60), -1);
  assert.equal(computeWheelSteering(100, 60), 1);
  assert.ok(computeWheelSteering(35, 60) > 0.4 && computeWheelSteering(35, 60) < 0.7);
});

test('normalizeMobileSettings validates values and clamps opacity safely', () => {
  const clamped = normalizeMobileSettings({
    steeringMode: 'wheel',
    controlSize: 'large',
    controlPosition: 'inward',
    controlOpacity: 0.1,
    vibrationEnabled: false,
  });
  assert.equal(clamped.steeringMode, 'wheel');
  assert.equal(clamped.controlSize, 'large');
  assert.equal(clamped.controlPosition, 'inward');
  assert.equal(clamped.controlOpacity, 0.45);
  assert.equal(clamped.vibrationEnabled, false);

  const fallback = normalizeMobileSettings({});
  assert.deepEqual(fallback, DEFAULT_MOBILE_SETTINGS);
});

test('unified InputManager merges mobile touch inputs with zero conflict and clears on pause', () => {
  const mgr = new InputManager();
  mgr.setTouchInput({ throttle: 1, steering: -0.7, brake: 0, handbrake: false });
  assert.deepEqual(mgr.getVehicleInput(), {
    throttle: 1,
    brake: 0,
    steering: -0.7,
    handbrake: false,
  });

  mgr.setPaused(true);
  assert.deepEqual(mgr.getVehicleInput(), {
    throttle: 0,
    brake: 0,
    steering: 0,
    handbrake: false,
  });
});
