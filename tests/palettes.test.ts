import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blended, brightnessOf, fromOklab, hueApart, linearOf, toneOf, toOklab, type Colour } from '../src/engine/world/colour.ts';
import { coloured, HARMONIES, harmonised, widthOf, harmonyOf, paintsIn, rolesOf, ROLE_NAMES, type Paint } from '../src/engine/world/palette-harmony.ts';
import { BIOME_STATES, DAY_STATES, DAY_TURNS, DERIVED, FLORA_BIOMES, paletteOf, PALETTES, rulingRoles, type PaletteName } from '../src/engine/world/palettes.ts';

const HEX = /^#[0-9a-f]{6}$/;
const NAMES = Object.keys(PALETTES) as PaletteName[];
const near = (a: Colour, b: Colour, slack: number): boolean => a.every((channel, index) => Math.abs(channel - b[index]!) < slack);

test('every paint is stored as its lit colour with a darker shadow beside it', () => {
  for (const name of NAMES) {
    for (const [paint, [lit, shadow]] of Object.entries(PALETTES[name] as Record<string, readonly [string, string]>)) {
      assert.match(lit, HEX, `${name}.${paint}`);
      assert.match(shadow, HEX, `${name}.${paint}`);
      assert.ok(brightnessOf(linearOf(lit)) > brightnessOf(linearOf(shadow)), `${name}.${paint}: the stored lit colour is not brighter than its shadow`);
    }
  }
});

test('every palette that gets used fits a scheme of the colour wheel with no stray hue', () => {
  for (const name of NAMES) {
    const harmony = harmonyOf(paletteOf(name));
    assert.ok(harmony.scheme in HARMONIES);
    assert.ok(harmony.stray < 0.5, `${name} strays ${harmony.stray.toFixed(1)} degrees from ${harmony.scheme}`);
    paletteOf(name).filter(coloured).forEach((paint) => {
      const turns = HARMONIES[harmony.scheme].map((spoke) => Math.abs(hueApart(toneOf(paint.lit).hue, harmony.base + spoke)));
      assert.ok(Math.min(...turns) <= widthOf(harmony.scheme) + 0.5, `${name}.${paint.name} sits ${Math.min(...turns).toFixed(0)} degrees off its spoke`);
    });
  }
});

test('the guardrail turns a stray hue onto the scheme and leaves a palette that already fits alone', () => {
  const clashing: readonly Paint[] = paintsIn({ red: ['#d03030', '#701818'], ochre: ['#c8a020', '#685010'], green: ['#40b840', '#206020'], blue: ['#3070d0', '#183870'], magenta: ['#c030c0', '#601860'] });
  assert.ok(harmonyOf(clashing).stray > 1, 'the clashing set should not fit as it stands');
  const mended = harmonised(clashing);
  assert.ok(harmonyOf(mended).stray < 0.5);
  mended.forEach((paint, index) => assert.ok(Math.abs(toneOf(paint.lit).lightness - toneOf(clashing[index]!.lit).lightness) < 0.03, 'mending changes hue, not lightness'));
  const fitting = paintsIn({ blue: ['#3060d0', '#183070'], orange: ['#d09030', '#704818'] });
  assert.equal(harmonyOf(fitting).scheme, 'complementary');
  harmonised(fitting).forEach((paint, index) => assert.deepEqual(paint, fitting[index]));
});

test('colours blend through a space where steps look even, the short way round the wheel', () => {
  const [red, violet] = [linearOf('#e03030'), linearOf('#8030e0')];
  assert.ok(near(blended(red, violet, 0), red, 2e-3) && near(blended(red, violet, 1), violet, 2e-3));
  const middle = toneOf(blended(red, violet, 0.5));
  const between = Math.abs(hueApart(toneOf(red).hue, middle.hue)) + Math.abs(hueApart(middle.hue, toneOf(violet).hue));
  assert.ok(Math.abs(between - Math.abs(hueApart(toneOf(red).hue, toneOf(violet).hue))) < 1, 'the blend left the short arc');
  assert.ok(middle.chroma > Math.min(toneOf(red).chroma, toneOf(violet).chroma) * 0.95, 'the blend went grey in the middle');
  assert.ok(near(fromOklab(toOklab(red)), red, 1e-3));
});

test('every biome has a ruler for dawn, day, dusk and midnight, and no two biomes share a day palette', () => {
  const days = FLORA_BIOMES.map((biome) => BIOME_STATES[biome].day);
  assert.equal(new Set(days).size, FLORA_BIOMES.length);
  for (const biome of FLORA_BIOMES) {
    assert.notEqual(BIOME_STATES[biome].day, DERIVED, `${biome} needs a painted day palette`);
    for (const state of DAY_STATES) ROLE_NAMES.forEach((role) => rulingRoles(biome, state)[role].forEach((channel) => assert.ok(channel >= 0 && channel <= 1, `${biome} ${state} ${role}`)));
  }
});

test('a dawn derived from the day is paler and lighter, and a derived dusk is warmer with deeper shadows', () => {
  const fromWarm = (colour: Colour): number => Math.abs(hueApart(toneOf(colour).hue, toneOf(DAY_TURNS.duskWarm).hue));
  for (const biome of FLORA_BIOMES) {
    const [dawn, day, dusk] = [rulingRoles(biome, 'dawn'), rulingRoles(biome, 'day'), rulingRoles(biome, 'dusk')];
    if (BIOME_STATES[biome].dawn === DERIVED) {
      assert.ok(toneOf(dawn.dominant).lightness > toneOf(day.dominant).lightness, `${biome}: dawn is not lighter`);
      assert.ok(toneOf(dawn.dominant).chroma < toneOf(day.dominant).chroma, `${biome}: dawn is not paler`);
    }
    if (BIOME_STATES[biome].dusk === DERIVED) {
      assert.ok(fromWarm(dusk.dominant) < fromWarm(day.dominant) || fromWarm(dusk.dominant) < 5, `${biome}: dusk is not warmer`);
      assert.ok(toneOf(dusk.dark).lightness < toneOf(day.dark).lightness, `${biome}: dusk shadows are not deeper`);
    }
  }
});

test('the roles of a palette are its own colours: the first paint leads and the accent sits farthest round the wheel', () => {
  for (const name of NAMES) {
    const paints = paletteOf(name);
    const roles = rolesOf(paints);
    const hued = paints.filter(coloured);
    assert.deepEqual(roles.dominant, hued[0]!.lit, name);
    const apart = (colour: Colour): number => Math.abs(hueApart(toneOf(roles.dominant).hue, toneOf(colour).hue));
    hued.forEach((paint) => assert.ok(apart(paint.lit) <= apart(roles.accent) + 1e-6, `${name}: ${paint.name} is farther round than the accent`));
  }
});
