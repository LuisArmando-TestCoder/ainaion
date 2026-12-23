/** @central The Impressionist light rules: shadows hold the complement of the light, tints never change brightness, the four hours differ, and nothing snaps through the day. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brightnessOf, hueApart, toneOf } from '../src/engine/world/colour.ts';
import { dayStateShares, type StateShares } from '../src/engine/world/day-state.ts';
import { impressionOf } from '../src/engine/world/impressionism.ts';
import { DAY_STATES } from '../src/engine/world/palettes.ts';

const only = (state: number): StateShares => DAY_STATES.map((_, index) => (index === state ? 1 : 0)) as unknown as StateShares;
const hours = DAY_STATES.map((_, state) => impressionOf(only(state), 1));

test('shadows take the complement of the light at every hour', () => {
  hours.forEach(({ light, shade }, state) => {
    const apart = Math.abs(hueApart(toneOf(light).hue, toneOf(shade).hue));
    assert.ok(apart > 150, `${DAY_STATES[state]}: ${apart.toFixed(0)} degrees apart`);
  });
});

test('a tint changes the colour of light and never how much there is', () => {
  for (const snow of [0, 0.5, 1]) {
    for (let elevation = -1; elevation <= 1; elevation += 0.05) {
      const { light, shade } = impressionOf(dayStateShares(elevation, 0.05), snow);
      for (const tint of [light, shade]) assert.ok(Math.abs(brightnessOf(tint) - 1) < 1e-6 && Math.min(...tint) > 0, `${tint}`);
    }
  }
});

test('the four hours are painted in different light, and dawn and dusk are the haziest', () => {
  hours.forEach((one, index) => hours.slice(index + 1).forEach((other) => assert.ok(Math.hypot(...one.light.map((value, axis) => value - other.light[axis]!)) > 0.08)));
  const [dawn, day, dusk, midnight] = hours.map(({ veil }) => veil);
  assert.ok(Math.min(dawn!, dusk!) > Math.max(day!, midnight!));
});

test('the colours melt through the day without a jump, strongest over snow', () => {
  let last = impressionOf(dayStateShares(-1, 0.3), 1);
  for (let elevation = -1; elevation <= 1; elevation += 0.002) {
    const next = impressionOf(dayStateShares(elevation, 0.3), 1);
    next.light.forEach((value, axis) => assert.ok(Math.abs(value - last.light[axis]!) < 0.02));
    last = next;
  }
  const strength = (snow: number): number => Math.hypot(...impressionOf(only(2), snow).light.map((value) => value - 1));
  assert.ok(strength(1) > 2 * strength(0));
});
