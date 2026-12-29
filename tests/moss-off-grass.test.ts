/** @central Lawns under the earth are closed and dark of moss. No moss glows where grass grows: every paint that draws the glowing moss and every light of the cave lawns asks the one rule for it, and the rule holds from the slope the grass is sown on. That the cover of a lawn has no gap is held in sods.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_LAWN, CAVE_PATCHES, MOSS_OFF_GRASS, MOSS_ROUND_WGSL } from '../src/engine/gpu/shaders/cave-wall.wgsl.ts';
import { caveRockWgsl } from '../src/engine/gpu/shaders/cave-rock.wgsl.ts';
import { CAVE_LAWN_WGSL, RIFT_LAWN_WGSL } from '../src/engine/gpu/shaders/lawn-light.wgsl.ts';
import { rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { CAVE_MEADOW } from '../src/engine/world/cave/cave-turf.ts';
import { ROOT_LAWN } from '../src/engine/mesh/roots/root-lawn.ts';
import { LARGE } from './support/large-planet.ts';
import { smoothstep } from '../src/engine/math/smoothstep.ts';

const { levelFrom, levelOver, dry, even, pools } = MOSS_OFF_GRASS;
const grassShare = (level: number, overWater: number): number => smoothstep(levelFrom - levelOver, levelFrom, level) * smoothstep(...dry, overWater);
const glowOffGrass = (glow: number, grass: number): number => glow - grass * (Math.max(glow, 0) + 1);

test('no moss glows on any slope that grass is sown on, and all of it glows on walls, roofs and in river beds', () => {
  for (const level of [CAVE_MEADOW.levelFrom, ROOT_LAWN.levelFrom, 1]) {
    assert.equal(grassShare(level, 1), 1);
    assert.ok(glowOffGrass(1, grassShare(level, 1)) < 0);
  }
  for (const [level, overWater] of [[0, 1], [-1, 1], [1, 0]] as const) assert.equal(glowOffGrass(0.7, grassShare(level, overWater)), 0.7);
});

test('a lawn beside the brightest moss is hardly brighter than one far from any', () => {
  const lit = (light: number): number => CAVE_LAWN.dim + CAVE_LAWN.lit * Math.min(even[1] + pools * light, 1);
  assert.ok(lit(CAVE_PATCHES.power[1] / 2) / lit(0) < 2);
});

test('every paint of the glowing moss and every light of a cave lawn asks the rule', () => {
  for (const shader of [caveRockWgsl({ recipe: LARGE, seed: 7 }), rootsStoneWgsl({ recipe: LARGE, seed: 7 })]) {
    assert.match(shader, /let grass = grassShare\(/);
    assert.match(shader, /mossBesideGrass\([^;]*, grass\)/);
  }
  for (const lawn of [CAVE_LAWN_WGSL, RIFT_LAWN_WGSL]) assert.match(lawn.slice(lawn.indexOf('fn lawnGlow(')), /lightOnGrass\(/);
  assert.match(MOSS_ROUND_WGSL, /fn glowOffGrass\(/);
});
