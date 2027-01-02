import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AURORA, auroraStrength, auroraTones } from '../src/engine/world/aurora.ts';
import { hueApart, toneOf, toOklab, type Colour } from '../src/engine/world/colour.ts';
import type { BiomeShares } from '../src/engine/world/palette-blend.ts';
import { SHADERS } from '../verify/shader-sources.ts';
import { FLORA_BIOMES, rulingRoles, type FloraBiome } from '../src/engine/world/palettes.ts';

const shared = (a: FloraBiome, b: FloraBiome, share: number): BiomeShares => Object.fromEntries(FLORA_BIOMES.map((each) => [each, (each === a ? 1 - share : 0) + (each === b ? share : 0)])) as BiomeShares;
const apart = (a: Colour, b: Colour): number => Math.hypot(...toOklab(a).map((value, index) => value - toOklab(b)[index]!));
const HUE_SLACK = 12;
const SMOOTH_STEP = 0.03;

test('over one biome the aurora glows in the hues of the midnight palette that rules it', () => {
  for (const biome of FLORA_BIOMES) {
    const tones = auroraTones(shared(biome, biome, 0));
    const roles = rulingRoles(biome, 'midnight');
    assert.ok(Math.abs(hueApart(toneOf(tones.low).hue, toneOf(roles.dominant).hue)) < HUE_SLACK, `${biome} low edge`);
    assert.ok(Math.abs(hueApart(toneOf(tones.high).hue, toneOf(roles.accent).hue)) < HUE_SLACK, `${biome} high edge`);
    assert.ok(toneOf(tones.low).lightness > 0.6, `${biome} aurora is dim`);
  }
});

test('walking from one biome into the next, the aurora changes without a jump', () => {
  for (const from of FLORA_BIOMES) {
    for (const to of FLORA_BIOMES) {
      for (let share = 0; share < 1; share += 0.05) {
        const here = auroraTones(shared(from, to, share));
        const next = auroraTones(shared(from, to, share + 0.05));
        assert.ok(apart(here.low, next.low) < SMOOTH_STEP && apart(here.high, next.high) < SMOOTH_STEP, `${from} to ${to} at ${share.toFixed(2)}`);
      }
    }
  }
});

test('the aurora is absent by day and whole in the deep of night', () => {
  assert.equal(auroraStrength(0.5), 0);
  assert.equal(auroraStrength(AURORA.showsBelowSun), 0);
  assert.equal(auroraStrength(-0.8), 1);
  assert.ok(auroraStrength(-0.15) > 0 && auroraStrength(-0.15) < 1);
});

test('the aurora is marched only in the small picture of the sky, and every full picture reads it there', () => {
  const marching = Object.keys(SHADERS).filter((name) => SHADERS[name]!.includes('fn auroraLight('));
  assert.ok(marching.length > 0 && marching.every((name) => /(^| )sky$/.test(name)), marching.join(', '));
  for (const name of ['composite', 'cloudscape composite']) assert.equal(SHADERS[name]!.match(/auroraSeen\((pixel|swayed)\)/g)?.length, 2, name);
});
