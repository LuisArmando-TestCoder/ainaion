/** @central The last light of the sun on Voluna: whole while the sun is up, later gone the higher a thing stands, never a jump, and gone everywhere on the land before night is whole. Terra keeps its plain sun. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/index.ts';
import { lastLightShare, NO_LAST_LIGHT, nightStrength, PLANET, VOLUNA_NIGHT, VOLUNA_SHAPE } from '../src/engine/world/index.ts';

const HILLTOP = 170;
const { radius } = VOLUNA_SHAPE;
const lit = (elevation: number, metresUp: number): number => lastLightShare(VOLUNA_SHAPE.lastLight!, radius, elevation, metresUp);
const night = (elevation: number, metresUp: number): number => nightStrength(VOLUNA_NIGHT, [0, 1, 0], [Math.sqrt(1 - elevation ** 2), elevation, 0] as Vec3, { metresUp, radius });

test('the sun is whole while it is up, and on a hill it goes later than in the valley', () => {
  for (const metresUp of [0, 60, HILLTOP]) assert.equal(lit(0.07, metresUp), 1);
  assert.ok(lit(-0.08, HILLTOP) > lit(-0.08, 5) + 0.3);
});

test('no tree still stands in sunlight when night is whole', () => {
  for (let metresUp = 0; metresUp <= HILLTOP; metresUp += 10) {
    for (let elevation = 0.1; elevation > -0.6; elevation -= 0.005) {
      if (night(elevation, metresUp) > 0.05) assert.equal(lit(elevation, metresUp), 0, `${metresUp} m up, sun at ${elevation}`);
      assert.ok(lit(elevation, metresUp) - lit(elevation - 0.005, metresUp) < 0.06, `a jump at ${elevation}`);
    }
  }
});

test('a planet without a last light of its own keeps the plain sun', () => {
  for (let elevation = -1; elevation <= 1; elevation += 0.1) assert.equal(lastLightShare(NO_LAST_LIGHT, PLANET.radius, elevation, 40), 1);
});
