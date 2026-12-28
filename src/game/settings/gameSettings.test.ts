import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GAME_SETTINGS, normalizeGameSettings } from './gameSettings';

test('normalizeGameSettings clamps volumes, zoom, sensitivity, and falls back safely', () => {
  const res = normalizeGameSettings({
    masterVolume: 5,
    engineVolume: -2,
    minimapZoom: 99,
    keyboardSensitivity: 0.1,
    minimapMode: 'north-up',
    selectedVehicleId: 'titan-suv',
    shadowQuality: 'high',
    renderDistance: 'far',
  });
  assert.equal(res.masterVolume, 1);
  assert.equal(res.engineVolume, 0);
  assert.equal(res.minimapZoom, 2.2);
  assert.equal(res.keyboardSensitivity, 0.6);
  assert.equal(res.minimapMode, 'north-up');
  assert.equal(res.selectedVehicleId, 'titan-suv');
  assert.equal(res.shadowQuality, 'high');
  assert.equal(res.renderDistance, 'far');

  const empty = normalizeGameSettings(null);
  assert.deepEqual(empty, DEFAULT_GAME_SETTINGS);
});
