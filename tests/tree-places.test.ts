import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BARK_HABITS } from '../src/engine/mappings/textures/index.ts';
import { alongLimb, LIMB_SPAN, PETAL_MARK } from '../src/engine/mesh/sanctuary/brush.ts';
import { junglePlaceAt, JUNGLE_PLACE } from '../src/engine/world/roots/jungle-place.ts';
import { PLACE_SAYS } from '../src/engine/mappings/places/index.ts';

const FINEST_BARK = 0.0065;

test('a limb of the sanctuary tells its bark how far along it is, finer than a fibre', () => {
  const told = (metres: number): number => {
    const { coarse, fine } = alongLimb(metres);
    assert.ok(Math.abs(coarse) <= 127 && fine < PETAL_MARK);
    return ((coarse + 127) * PETAL_MARK + fine) * (LIMB_SPAN / (254 * PETAL_MARK - 1));
  };
  for (let metres = 0; metres <= LIMB_SPAN; metres += 0.37) assert.ok(Math.abs(told(metres) - metres) < FINEST_BARK / 2, `${metres}`);
});

test('every kind of bark is its own', () => {
  const seen = Object.values(BARK_HABITS).map((habit) => JSON.stringify(habit));
  assert.equal(new Set(seen).size, seen.length);
});

test('the jungle is never damper at its edge than in its heart, and stays a place', () => {
  const places = Array.from({ length: 60 }, (_, index) => junglePlaceAt([-700 + 24 * index, 170, 300 - 11 * index]));
  for (const place of places) {
    for (const word of PLACE_SAYS) assert.ok(Math.abs(place[word]) <= 1, word);
    assert.ok(place.damp <= JUNGLE_PLACE.land.damp);
  }
  assert.ok(new Set(places.map(({ damp }) => damp.toFixed(1))).size > 2);
});
