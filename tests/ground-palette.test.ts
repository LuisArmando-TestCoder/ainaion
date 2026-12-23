import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toneOf, toOklab } from '../src/engine/world/colour.ts';
import { GROUND_PALETTE, groundShadow } from '../src/engine/world/ground-palette.ts';
import { DAY_STATES, FLORA_BIOMES, rulingRoles } from '../src/engine/world/palettes.ts';

const BLUE_AXIS = 2;
const ROUNDING = 0.005;

test('no ground shadow is black, chalky or grey', () => {
  for (const biome of FLORA_BIOMES) {
    for (const state of DAY_STATES) {
      const tone = toneOf(groundShadow(biome, state));
      assert.ok(tone.lightness >= GROUND_PALETTE.shadowDarkest - ROUNDING && tone.lightness <= GROUND_PALETTE.shadowLightest + ROUNDING, `${biome} ${state} lightness ${tone.lightness}`);
      assert.ok(tone.chroma >= GROUND_PALETTE.shadowLeastChroma - ROUNDING, `${biome} ${state} chroma ${tone.chroma}`);
    }
  }
});

test('a ground shadow is never warmer than the colour that rules its biome', () => {
  for (const biome of FLORA_BIOMES) {
    for (const state of DAY_STATES) {
      const shadow = toOklab(groundShadow(biome, state))[BLUE_AXIS];
      const ruler = toOklab(rulingRoles(biome, state).dominant)[BLUE_AXIS];
      assert.ok(shadow <= ruler + ROUNDING, `${biome} ${state}`);
    }
  }
});

test('snow follows its palette the most and meadow the least, so grass keeps its green', () => {
  const follows = GROUND_PALETTE.follows;
  assert.ok(follows.snow > follows.sand && follows.sand > follows.rock && follows.rock > follows.meadow);
});
