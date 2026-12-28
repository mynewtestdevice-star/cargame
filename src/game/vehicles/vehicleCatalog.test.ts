import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CUSTOMIZATION,
  getVehicleEntry,
  normalizeCustomization,
  VEHICLE_CATALOG,
} from './vehicleCatalog';

test('vehicle catalog exposes 3 distinct vehicles with unique physics profiles', () => {
  assert.ok(VEHICLE_CATALOG.length >= 3);
  const ids = new Set(VEHICLE_CATALOG.map((v) => v.id));
  assert.equal(ids.size, VEHICLE_CATALOG.length);

  const gt = getVehicleEntry('meridian-gt');
  const apex = getVehicleEntry('apex-rs');
  const suv = getVehicleEntry('titan-suv');

  assert.ok(apex.profile.handling.maxSpeedKmh > gt.profile.handling.maxSpeedKmh);
  assert.ok(suv.profile.massKg > gt.profile.massKg);
  assert.ok(suv.profile.dimensions.wheelRadius > gt.profile.dimensions.wheelRadius);
  assert.ok(apex.stats.handling > suv.stats.handling);
});

test('normalizeCustomization safely validates colors, rim styles, and headlights', () => {
  const valid = normalizeCustomization({
    paintColor: '#a8242e',
    wheelColor: '#4e555e',
    rimStyle: 'five_spoke',
    headlightStyle: 'amber',
  });
  assert.equal(valid.paintColor, '#a8242e');
  assert.equal(valid.rimStyle, 'five_spoke');
  assert.equal(valid.headlightStyle, 'amber');

  const fallback = normalizeCustomization({
    paintColor: 'not-a-hex',
    wheelColor: '',
    rimStyle: 'invalid' as never,
    headlightStyle: 'laser' as never,
  });
  assert.deepEqual(fallback, DEFAULT_CUSTOMIZATION);
});
