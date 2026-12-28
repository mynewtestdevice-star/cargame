import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectMobileViewport,
  getRecommendedPreset,
  resolveGraphicsSettings,
} from './graphicsConfig';

test('mobile detection flags narrow viewports and coarse pointers', () => {
  assert.equal(detectMobileViewport(390, true), true);
  assert.equal(detectMobileViewport(640, false), true);
  assert.equal(detectMobileViewport(1440, false), false);
});

test('recommended preset avoids excessive default cost on mobile', () => {
  assert.equal(getRecommendedPreset({ isMobile: true, isSoftwareGl: false }), 'medium');
  assert.equal(getRecommendedPreset({ isMobile: false, isSoftwareGl: false }), 'high');
});

test('ultra preset caps pixel ratio and shadow map size on mobile devices', () => {
  const mobileUltra = resolveGraphicsSettings('ultra', {
    isMobile: true,
    isSoftwareGl: false,
    devicePixelRatio: 3,
    hardwareMaxAnisotropy: 16,
  });
  assert.equal(mobileUltra.pixelRatio, 1.5);
  assert.equal(mobileUltra.shadowMapSize, 1024);

  const desktopUltra = resolveGraphicsSettings('ultra', {
    isMobile: false,
    isSoftwareGl: false,
    devicePixelRatio: 2,
    hardwareMaxAnisotropy: 16,
  });
  assert.equal(desktopUltra.pixelRatio, 2);
  assert.equal(desktopUltra.shadowMapSize, 2048);
  assert.equal(desktopUltra.shadowsEnabled, true);
});

test('software WebGL disables costly render passes while preserving fog and preset id', () => {
  const sw = resolveGraphicsSettings('high', {
    isMobile: false,
    isSoftwareGl: true,
    devicePixelRatio: 2,
    hardwareMaxAnisotropy: 8,
  });
  assert.equal(sw.presetId, 'high');
  assert.equal(sw.pixelRatio, 1);
  assert.equal(sw.shadowsEnabled, false);
  assert.equal(sw.antialias, false);
});
