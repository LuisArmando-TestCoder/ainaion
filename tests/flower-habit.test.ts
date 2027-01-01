/** @central Holds that flowers can be told apart by their leaves and that no meadow stands at one single moment of its life. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOUQUETS } from '../src/engine/world/bouquets.ts';
import { FLOWER_KINDS } from '../src/engine/world/flora.ts';
import { FLOWER_LIFE, LEAF_FORM_NAMES } from '../src/engine/world/flower-habit.ts';

test('every ground grows at least three shapes of leaf, and no shape is left unused', () => {
  for (const [ground, kinds] of Object.entries(BOUQUETS)) assert.ok(new Set(kinds.map(({ leaf }) => leaf)).size >= 3, ground);
  const used = new Set([...Object.values(BOUQUETS).flat(), ...FLOWER_KINDS].map(({ leaf }) => leaf));
  assert.deepEqual(LEAF_FORM_NAMES.filter((form) => !used.has(form)), []);
});

test('most flowers stand open, some are in bud and some are spent, even where nobody is thirsty', () => {
  const { closedUntil, budUntil, withersFrom, thirst } = FLOWER_LIFE;
  assert.ok(closedUntil > 0 && closedUntil < budUntil && budUntil < withersFrom - thirst);
  assert.ok(withersFrom - budUntil > 0.5 && withersFrom < 0.9);
});
