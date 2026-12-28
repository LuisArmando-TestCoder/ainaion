/** @central The sun does not show through a thick cloud: what is left of its disc behind one is fainter than the cloud, on every planet, straight on and in the salt mirror, while an open sky keeps the disc whole. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EVENING_SKY, SUN_DISC, sunShown } from '../src/engine/world/index.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const SUN_INTENSITY = 5.5;
const CLOUD_LEAST_PASSES = 0.02;
const CLOUD_BRIGHTNESS = Math.min(...EVENING_SKY.cloudShade);
const DISC = SUN_DISC.brightness * SUN_INTENSITY * EVENING_SKY.discDims;

const discBehind = (passes: number): number => DISC * sunShown(1, passes) * passes;

test('the disc is whole in a clear sky and grows fainter with every bit of cloud', () => {
  assert.equal(sunShown(1, 1), 1);
  assert.equal(sunShown(0, 1), 0);
  for (let passes = 0.01; passes <= 1; passes += 0.01) assert.ok(discBehind(passes) >= discBehind(passes - 0.01));
});

test('nothing of the disc is left behind a thick cloud, though the little light the cloud lets through would still outshine it', () => {
  assert.ok(DISC * CLOUD_LEAST_PASSES > CLOUD_BRIGHTNESS);
  for (const passes of [0, CLOUD_LEAST_PASSES, SUN_DISC.cloudsHideBelow]) assert.equal(discBehind(passes), 0);
});

test('a thin veil leaves the sun as it was', () => {
  assert.equal(sunShown(1, SUN_DISC.cloudsLeaveAbove), 1);
});

test('every sky says how much passes its clouds, and every picture of the sky hides the sun by it', () => {
  for (const name of ['sky', 'cloudscape sky']) assert.match(SHADERS[name]!, /mist\.transmittance, clouds\.transmittance\)\)/, name);
  for (const name of ['composite', 'cloudscape composite']) {
    const looks = SHADERS[name]!.split('\n').filter((line) => line.includes('= farthestLight('));
    assert.equal(looks.length, 2, name);
    assert.match(SHADERS[name]!, /let shownSun = sunShown\(.*skyAt\(pixel, limit\)\.pastClouds\);/, name);
    for (const look of looks) assert.match(look, /shownSun|sky\.pastClouds/, name);
  }
});

test('the glint of the sun on water goes out behind a cloud by the same rule as its disc', () => {
  for (const name of ['composite', 'cloudscape composite']) {
    const glints = SHADERS[name]!.split('\n').filter((line) => line.includes('let glint = '));
    assert.ok(glints.length > 0 && glints.every((line) => line.includes('sunPastClouds(p)')), name);
    assert.match(SHADERS[name]!, /return past \* sunShown\(1\.0, past\);/, name);
  }
});
