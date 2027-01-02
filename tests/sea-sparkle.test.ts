import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEA_SPARKLE, SEA_SPARKLE_WGSL } from '../src/engine/techniques/sea-sparkle.wgsl.ts';
import { SURF } from '../src/engine/world/surf.ts';
import { SHADERS } from '../verify/shader-sources.ts';

test('every shader of open water asks the one light of living water, and only after dark', () => {
  const waters = Object.entries(SHADERS).filter(([, code]) => code.includes('fn shadeWater(') || code.includes('fn shoreOf('));
  assert.ok(waters.length >= 3, `${waters.length} waters`);
  for (const [name, code] of waters) {
    assert.match(code, /if \(!isSparkling\(\)\) \{/, name);
    assert.ok(code.split('seaSparkle(').length > 2, name);
  }
});

test('its colours are blue, and each finer spark is smaller than the cell it lies in', () => {
  for (const [red, green, blue] of Object.values(SEA_SPARKLE.tints)) assert.ok(blue > green && green > red);
  SEA_SPARKLE.sparks.forEach(({ metres, size }, which, all) => {
    assert.ok(size < metres / 10);
    if (which > 0) assert.ok(metres < all[which - 1]!.metres);
  });
  assert.ok(SEA_SPARKLE_WGSL.includes('fn sparksOf('));
});

test('the tongues of the surf lie one behind the other', () => {
  assert.deepEqual([...SURF.stirs.tongues].sort((a, b) => a - b), [...SURF.stirs.tongues]);
});
