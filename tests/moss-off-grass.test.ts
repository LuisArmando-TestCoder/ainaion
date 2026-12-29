/** @central Lawns under the earth are closed and dark of moss. No moss glows where grass grows: every paint that draws the glowing moss and every light of the cave lawns asks the one rule for it, and the rule holds from the slope the grass is sown on. The cover of a lawn has no gap, near or far, on any slope. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_LAWN, CAVE_PATCHES, MOSS_OFF_GRASS, MOSS_ROUND_WGSL } from '../src/engine/gpu/shaders/cave-wall.wgsl.ts';
import { CAVE_ROCK_WGSL } from '../src/engine/gpu/shaders/cave-rock.wgsl.ts';
import { CAVE_GRASS_LIGHT, JUNGLE_GRASS_LIGHT, rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { CAVE_MEADOW } from '../src/engine/mesh/cave/cave-meadow.ts';
import { ROOT_TUFTS } from '../src/engine/mesh/roots/root-tufts.ts';
import { evenCover } from '../src/engine/mesh/strewn/even-cover.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { LARGE } from './support/large-planet.ts';
import { smoothstep } from '../src/engine/math/smoothstep.ts';

const { levelFrom, levelOver, dry, even, pools } = MOSS_OFF_GRASS;
const grassShare = (level: number, overWater: number): number => smoothstep(levelFrom - levelOver, levelFrom, level) * smoothstep(...dry, overWater);
const glowOffGrass = (glow: number, grass: number): number => glow - grass * (Math.max(glow, 0) + 1);

test('no moss glows on any slope that grass is sown on, and all of it glows on walls, roofs and in river beds', () => {
  for (const level of [CAVE_MEADOW.levelFrom, ROOT_TUFTS.levelFrom, 1]) {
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
  for (const shader of [CAVE_ROCK_WGSL, rootsStoneWgsl('', { recipe: LARGE, seed: 7 })]) {
    assert.match(shader, /let grass = grassShare\(/);
    assert.match(shader, /mossBesideGrass\([^;]*, grass\)/);
  }
  for (const { glow } of [CAVE_GRASS_LIGHT, JUNGLE_GRASS_LIGHT]) assert.match(glow, /lightOnGrass\(/);
  assert.match(MOSS_ROUND_WGSL, /fn glowOffGrass\(/);
});

test('a lawn has no bald spot on any slope or across a seam, and thins out evenly from afar', () => {
  const [side, perSquare] = [12, 12];
  for (const climbs of [0, 0.6, 1.6]) {
    const at = (x: number, z: number): Vec3 => [x, x * climbs, z];
    const spots = [[at(0, 0), at(0, side), at(side, 0)], [at(side, 0), at(0, side), at(side, side)]].flatMap((triangle) => [...evenCover(triangle as [Vec3, Vec3, Vec3], { perSquare, seed: 3 })]
      .map(({ shares, rank }) => ({ rank, x: triangle.reduce((sum, [x], corner) => sum + x * shares[corner]!, 0), z: triangle.reduce((sum, [, , z], corner) => sum + z * shares[corner]!, 0) })));
    const surface = side * side * Math.hypot(1, climbs);
    assert.ok(Math.abs(spots.length / surface / perSquare - 1) < 0.08, `${(spots.length / surface).toFixed(1)} tufts on each square metre`);
    for (const kept of [1, 0.5, 0.25]) {
      const left = spots.filter(({ rank }) => rank < kept);
      const farthest = Math.max(...Array.from({ length: 1600 }, (_, index) => [1 + (index % 40) * 0.25, 1 + Math.floor(index / 40) * 0.25] as const).map(([x, z]) => Math.min(...left.map((spot) => Math.hypot(spot.x - x, spot.z - z)))));
      assert.ok(farthest < 1.35 / Math.sqrt(perSquare * kept), `a bald spot of ${farthest.toFixed(2)} m with ${kept} of the tufts`);
    }
  }
});
