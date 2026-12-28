/** @central Holds Voluna's high mountains to their place: they rise above the soft green ranges and stay under the ceiling the engine draws up to, snow lies on them and nowhere low, no grassland is ever broken by one, and the land around the rift and the rivers is left as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { erodedRanges } from '../src/engine/techniques/index.ts';
import { biomesOf } from '../src/engine/world/biome.ts';
import { heightOf, twin } from '../src/engine/world/planet-recipe.ts';
import { VOLUNA_PEAKS, VOLUNA_RIVERS } from '../src/engine/world/planets/voluna.ts';
import { wayTo } from '../src/engine/world/roots/salar.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const SPOTS = 60000;
const { shape: { radius, terrainCeiling }, landforms, grasslands } = VOLUNA_OF_THE_WORLD;
const land = heightOf(VOLUNA_OF_THE_WORLD);
const withoutPeaks = heightOf({ ...VOLUNA_OF_THE_WORLD, landforms: landforms.filter(({ called }) => called !== 'erodedRanged') });
const at = (height: typeof land, up: Vec3): number => height(...scale(up, radius), WORLD_SEED);
const spots = Array.from({ length: SPOTS }, (_, index): { readonly up: Vec3; readonly high: number; readonly raised: number } => {
  const y = 1 - (2 * index + 1) / SPOTS;
  const wide = Math.sqrt(1 - y * y);
  const up: Vec3 = [wide * Math.cos(index * 2.399963), y, wide * Math.sin(index * 2.399963)];
  const high = at(land, up);
  return { up, high, raised: high - at(withoutPeaks, up) };
});
const { biomeAt } = biomesOf(VOLUNA_OF_THE_WORLD);

test('the peaks stand far above the green ranges, under the ceiling, on a small part of the planet', () => {
  const highest = Math.max(...spots.map(({ high }) => high));
  assert.ok(highest > 400 && highest < terrainCeiling - 30, `${highest.toFixed(0)} m`);
  const share = spots.filter(({ raised }) => raised > 60).length / SPOTS;
  assert.ok(share > 0.03 && share < 0.25, `${(share * 100).toFixed(1)} percent`);
});

test('snow lies on the heights and never on low ground', () => {
  const snowAt = (up: Vec3, high: number): number => biomeAt(scale(up, radius + high), up, WORLD_SEED).snow;
  assert.ok(spots.filter(({ high }) => high > 400).every(({ up, high }) => snowAt(up, high) > 0.5));
  assert.ok(spots.filter(({ high }) => high < 120).every(({ up, high }) => snowAt(up, high) === 0));
});

test('no peak breaks a grassland, the rift or the country of the rivers', () => {
  for (const { up, raised } of spots) if (grasslands!.measure(up, WORLD_SEED) > 0) assert.ok(Math.abs(raised) < 1, `${raised.toFixed(1)} m`);
  const [x, z] = VOLUNA_RIVERS.middle;
  const [wide, near] = [VOLUNA_RIVERS.half, VOLUNA_PEAKS.risesFrom[0] / 2];
  const kept = [[0, 0], [near, 0], [0, -near], [x, z], [x - wide, z + wide], [x + wide, z]].map(([east, north]) => wayTo(RIFT_OF_THE_WORLD, east!, north!));
  for (const up of kept) assert.equal(at(land, up), at(withoutPeaks, up));
});

test('what water has worn is smoother on its flanks than folds that nothing wore', () => {
  const everywhere = twin('everywhere', () => 1, () => 'fn everywhere(up: vec3f) -> f32 { return 1.0; }');
  const roughnessOf = (erosion: number): number => {
    const { measure } = erodedRanges({ ...VOLUNA_PEAKS, erosion }, radius, everywhere);
    const heightAt = (up: Vec3, aside: number): number => measure(0, normalize(add(up, [aside / radius, 0, 0])), WORLD_SEED);
    return spots.slice(20000, 24000).reduce((sum, { up }) => sum + Math.abs(heightAt(up, 8) + heightAt(up, -8) - 2 * heightAt(up, 0)), 0);
  };
  assert.ok(roughnessOf(VOLUNA_PEAKS.erosion) < 0.8 * roughnessOf(0));
});
