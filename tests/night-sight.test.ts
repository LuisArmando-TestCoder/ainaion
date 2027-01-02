/** @central A night as eyes see it: it comes without a jump and is left behind on the way to space, faint light turns cool, lamplight stays warm, and the sky is never black. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, type Vec3 } from '../src/engine/math/index.ts';
import { hueKept, NIGHT_SIGHT, nightStrength, VOLUNA_NIGHT, VOLUNA_SHAPE } from '../src/engine/world/index.ts';

const UP: Vec3 = [0, 1, 0];
const sunAt = (height: number): Vec3 => [Math.sqrt(1 - height * height), height, 0];
const strengthAt = (height: number, metres = 2): number => nightStrength(VOLUNA_NIGHT, UP, sunAt(height), { metresUp: metres, radius: VOLUNA_SHAPE.radius });

test('night comes without a jump, and never while the sun is up', () => {
  assert.equal(strengthAt(0), 0);
  assert.equal(strengthAt(-0.3), 1);
  for (let height = 0.2; height > -0.5; height -= 0.002) assert.ok(strengthAt(height - 0.002) - strengthAt(height) < 0.03, `a jump at ${height}`);
  assert.equal(strengthAt(-0.5, VOLUNA_NIGHT.leavesAloft[1]), 0);
});

test('night waits on a mountain, where the sun is seen for longer, and is whole there before midnight', () => {
  assert.equal(strengthAt(-0.2, 150), 0);
  assert.ok(strengthAt(-0.2) > 0.5);
  assert.equal(strengthAt(-0.5, 150), 1);
});

test('faint light turns cool and lamplight on turf stays warm', () => {
  const [red, green, blue] = VOLUNA_NIGHT.silver;
  assert.ok(red < green && green < blue);
  assert.ok(hueKept([0.006, 0.012, 0.01]) < 0.05, 'grass under the night sky has no hue');
  assert.ok(hueKept([0.054, 0.043, 0.008]) > 0.8, 'turf two metres from a lantern keeps its own');
});

test('the night sky is never black and is lighter toward the horizon', () => {
  const weighed = (colour: readonly number[]): number => dot(colour as unknown as Vec3, NIGHT_SIGHT.rods);
  assert.ok(Math.min(...VOLUNA_NIGHT.zenith) > 0);
  assert.ok(weighed(VOLUNA_NIGHT.horizon) > 3 * weighed(VOLUNA_NIGHT.zenith));
});
