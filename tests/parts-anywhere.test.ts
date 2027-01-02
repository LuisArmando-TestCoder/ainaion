/** @central Tries the parts of the caves in a place that is no cave: a sloping garden with a path, a pond and a house, where rocks and plants of another make are strewn. Whatever passes here can be handed to any land. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { givesWay, metresToNearest } from '../src/engine/math/gives-way.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { type BrokenRockLook, brokenRocks, brokenRockSpots } from '../src/engine/mesh/strewn/broken-rocks.ts';
import { meshSpots, type Surface, type Surroundings } from '../src/engine/mesh/strewn/mesh-spots.ts';
import { standSpots } from '../src/engine/mesh/strewn/plant-stands.ts';
import { STONE_FORMS } from '../src/engine/mappings/geometry/index.ts';
import { CAVE_GROUND, caveGroundWgsl, fineSkinWgsl, wetShareBy } from '../src/engine/techniques/index.ts';
import { type BiomeRules, collisionsIn, sowBiomePatiently } from '../src/engine/world/placement-rules.ts';

const HOUSE: Vec3 = [20, 0, 20];
const POND = { at: [-15, -15], radius: 6, level: -3 } as const;
const slopes = (x: number): number => x * 0.2;
const toPond = (x: number, z: number): number => Math.hypot(x - POND.at[0], z - POND.at[1]) - POND.radius;

const garden: Surface = {
  corners: [-40, 40].flatMap((x) => [-40, 40].flatMap((z) => [x, slopes(x), z])),
  normals: Array.from({ length: 4 }, () => [-0.196, 0.98, 0]).flat(),
  triangles: [0, 1, 2, 2, 1, 3],
};

const around: Surroundings = {
  isInReach: () => true,
  isKeptClear: (at) => distanceBetween(at, HOUSE) < 12,
  toPath: ([x]) => Math.abs(x),
  offPath: 2,
  wetAt: ([x, , z]) => (toPond(x, z) < 4 ? 1 : 0),
  lightAt: () => 0.5,
};

const PEBBLES: BrokenRockLook = {
  strewn: { perSquare: 0.3, level: 0.9, seed: 5 },
  heaps: { metres: 20, from: -1, to: 0, noise: 6 },
  sizes: [0.1, 0.6],
  small: 1,
  squash: [[1, 1], [1, 1], [1, 1]],
  swells: { often: 1, by: 0.1 },
  cuts: { count: 0, at: [1, 1] },
  sunk: 0.1,
  finerFrom: [0.5, 1.0],
  form: STONE_FORMS.boulder,
  offPath: 1,
};
const LILY = { perSquare: 0.2, level: 0.9, seed: 9, sizes: [0.2, 0.4], stands: 0 } as const;
const RULES: BiomeRules = {
  borders: [],
  elements: {
    pebble: { room: { stem: 0.8, spread: 1, from: 0, to: 1 }, suits: [] },
    lily: { room: { stem: 0.1, spread: 0.6, from: 0, to: 1 }, suits: [({ wet }) => wet > 0.5] },
  },
};

test('rocks and plants of any make are strewn over any mesh, clear of its path, its house and each other', () => {
  const strewn = hurried(sowBiomePatiently(RULES, (kind) => (kind === 'pebble'
    ? brokenRockSpots(PEBBLES, meshSpots(garden, around, PEBBLES.strewn))
    : standSpots({ metres: 5, from: -1, to: 1, noise: 3 }, LILY, meshSpots(garden, around, LILY)))));
  const pebbles = strewn.filter(({ kind }) => kind === 'pebble');
  assert.ok(pebbles.length > 50 && strewn.length > pebbles.length);
  assert.deepEqual(collisionsIn(RULES, strewn), []);
  for (const { spot } of strewn) {
    assert.ok(Math.abs(spot[1] - slopes(spot[0])) < 1e-6);
    assert.ok(Math.abs(spot[0]) > around.offPath && distanceBetween(spot, HOUSE) >= 12);
  }
  for (const { spot: [x, , z] } of strewn.filter(({ kind }) => kind === 'lily')) assert.ok(toPond(x, z) < 4);
  const { corners, normals, triangles } = brokenRocks(PEBBLES, pebbles);
  assert.equal(corners.length, normals.length);
  assert.ok(triangles.every((corner) => corner < corners.length / 3));
});

test('any water that tells its level and its bank wets the ground beside it', () => {
  const wet = wetShareBy({ dryFrom: 1, span: 2, under: 2, beside: 1, dries: 1 }, [(x, z) => ({ level: POND.level, toBank: toPond(x, z) })]);
  assert.equal(wet([-15, POND.level, -15]), 0.5);
  assert.equal(wet([-15, POND.level - 1, -15]), 1);
  assert.equal(wet([30, POND.level, 30]), 0);
  assert.equal(wetShareBy({ dryFrom: 1, span: 2, under: 2, beside: 1, dries: 1 }, [])([0, 0, 0]), 0);
});

test('a surface keeps its measure near whatever asks for it and is free elsewhere', () => {
  const gives = givesWay([{ metresTo: metresToNearest([HOUSE, [0, 0, 0]], 6), within: [2, 5] }]);
  assert.equal(gives([21, 0, 20]), 0);
  assert.equal(gives([0, 0, 1]), 0);
  assert.equal(gives([-30, 0, 0]), 1);
  assert.ok(gives([20, 3.5, 20]) > 0 && gives([20, 3.5, 20]) < 1);
});

test('the paint and the fine skin are written for another look, another eye and another relief', () => {
  const red = caveGroundWgsl({ ...CAVE_GROUND, rock: { ...CAVE_GROUND.rock, grey: [0.9, 0.1, 0.1] }, stones: [] }, { grit: 'sand', sampler: 'sandSampler' });
  assert.match(red, /vec3f\(0\.9000, 0\.1000, 0\.1000\)/);
  assert.match(red, /textureSampleLevel\(sand, sandSampler,/);
  assert.doesNotMatch(red, /stone\d|grainSampler/);
  const skin = fineSkinWgsl({ levels: [{ pieces: 4, settles: [3, 6] }, { pieces: 2, settles: [10, 20] }], relief: [4, 6], rounds: 1, spacing: [0.1, 0.3] }, { eye: 'garden.eye', relief: 'duneRelief', group: 2 });
  assert.match(skin, /@group\(2\) @binding\(0\)/);
  assert.match(skin, /duneRelief\(bent, smoothed, spacing\)\.high/);
  assert.doesNotMatch(skin, /roots\.|broadRelief/);
});
