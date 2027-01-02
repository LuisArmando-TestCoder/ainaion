/** @central Holds what the materials of buildings promise to whoever wears them: all of them are asked in the same way, each goes from coarse to fine, and each looks right where no place has spoken. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUT_STONE_GRAMMAR, FLEECE_GRAMMAR, type LayeredGrammar, layeredWgsl, LEATHER_GRAMMAR, MARBLE_GRAMMAR, METAL_GRAMMAR, MORTAR_GRAMMAR, PILE_GRAMMAR, PLASTER_GRAMMAR, POTTERY_GRAMMAR, RUBBLE_GRAMMAR, SOOT_GRAMMAR, WEAVE_GRAMMAR, WICKER_GRAMMAR } from '../src/engine/mappings/textures/index.ts';

const MATERIALS: Readonly<Record<string, LayeredGrammar>> = { CUT_STONE_GRAMMAR, FLEECE_GRAMMAR, LEATHER_GRAMMAR, MARBLE_GRAMMAR, METAL_GRAMMAR, MORTAR_GRAMMAR, PILE_GRAMMAR, PLASTER_GRAMMAR, POTTERY_GRAMMAR, RUBBLE_GRAMMAR, SOOT_GRAMMAR, WEAVE_GRAMMAR, WICKER_GRAMMAR };

test('every building material is asked the same way, so one shader can wear them all', () => {
  for (const [name, grammar] of Object.entries(MATERIALS)) assert.match(layeredWgsl('grown', grammar), /fn grown\(spot: Spot, threads: Threads, damp: f32, worn: f32, aged: f32\) -> Grown/, name);
});

test('every building material goes from coarse to fine', () => {
  for (const [name, { bands }] of Object.entries(MATERIALS)) assert.ok(bands.every(({ metres }, index) => index === 0 || metres <= bands[index - 1]!.metres), name);
});

test('every building material still shows something where no place has spoken', () => {
  for (const [name, { bands }] of Object.entries(MATERIALS)) assert.ok(bands.every(({ alone = 1 }) => alone > 0), name);
});
