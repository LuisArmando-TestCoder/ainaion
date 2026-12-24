/** @central Proves shade takes the sky's colour: unchanged at noon, warm toward a low sun and bluer away from it, and even at night. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { brightnessOf } from '../src/engine/world/colour.ts';
import { SKY_LIGHT, skyLightOver } from '../src/engine/world/sky-light.ts';
import { TO_SATURN } from '../src/engine/world/saturn.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const EYE: Vec3 = [0, PLANET.radius, 0];
const under = (degrees: number): ReturnType<typeof skyLightOver> => skyLightOver(EYE, [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180), 0], 1);

test('at noon and at midnight the shade is what it always was', () => {
  for (const degrees of [90, -60]) for (const side of ['toward', 'away'] as const) for (const channel of under(degrees)[side]) assert.ok(Math.abs(channel - 1) < 1e-6, `${degrees} ${side} ${channel}`);
});

test('a low sun warms the shade on its side and leaves the other bluer', () => {
  const { toward, away } = under(3);
  assert.ok(toward[0] / toward[2] > 1.4, `toward ${toward}`);
  assert.ok(toward[0] / toward[2] > away[0] / away[2], `away ${away}`);
});

test('the sky changes the colour of the shade and hardly its brightness, at every height of the sun', () => {
  for (let degrees = -90; degrees <= 90; degrees += 1) {
    const light = under(degrees);
    for (const side of ['toward', 'away'] as const) {
      assert.ok(light[side].every((channel) => Number.isFinite(channel) && channel > 0), `${degrees}`);
      assert.ok(Math.abs(brightnessOf(light[side]) - 1) < 0.02, `${degrees} ${side} ${brightnessOf(light[side])}`);
    }
  }
});

test('Saturn lights the ground only where it stands in the sky, most when the sun is behind the world', () => {
  const away: Vec3 = [-TO_SATURN[0], -TO_SATURN[1], -TO_SATURN[2]];
  assert.ok(skyLightOver(TO_SATURN, away, 1).saturn > 0.99);
  assert.equal(skyLightOver(away, TO_SATURN, 1).saturn, 0);
  assert.ok(skyLightOver(TO_SATURN, normalize([TO_SATURN[0], TO_SATURN[1] + 0.2, TO_SATURN[2]]), 1).saturn < 0.05);
  assert.ok(brightnessOf(SKY_LIGHT.saturnShine) < 0.12);
});
