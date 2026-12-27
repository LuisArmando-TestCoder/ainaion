import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bowAt, PLANT_GAITS } from '../src/engine/gpu/shaders/plant-motion.wgsl.ts';
import { CROWNLESS, woodDrawWgsl, woodStateWgsl } from '../src/engine/gpu/shaders/wood-plants.wgsl.ts';
import { createWoodLists } from '../src/engine/gpu/wood-lists.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { WOOD_KINDS, WOOD_MODELS, woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { BUSHES } from '../src/engine/world/woodland/index.ts';

const LARGEST = 1.7;
const ROUNDING = 1e-4;
const CROWN_SLOT = 9;
const bend = PLANT_GAITS.bush.parts;
const { corners, triangles, models } = hurried(woodModelsPatiently());
const cornerAt = (index: number): Vec3 => [0, 1, 2].map((axis) => corners[index * SOLID_FLOATS + axis]! * LARGEST) as unknown as Vec3;
const bowed = ([x, y, z]: Vec3): Vec3 => {
  const { aside, sinks } = bowAt(bend, Math.max(y, 0));
  return [x + aside, y - sinks, z];
};
const edgesOf = (kind: string): readonly (readonly [Vec3, Vec3])[] => {
  const { firstIndex, indices } = models[WOOD_KINDS.indexOf(kind as never) * WOOD_MODELS.variants]!;
  return Array.from({ length: indices }, (_, at) => [cornerAt(triangles[firstIndex + at]!), cornerAt(triangles[firstIndex + (at % 3 === 2 ? at - 2 : at + 1)]!)] as const);
};

test('a bent stem keeps its foot, and no corner moves farther than the bend of its plant allows', () => {
  Object.keys(BUSHES).flatMap(edgesOf).forEach(([corner]) => assert.ok(distanceBetween(corner, bowed(corner)) <= bend * Math.max(corner[1], 0) + ROUNDING));
  assert.deepEqual(bowed([0.2, 0, 0.1]), [0.2, 0, 0.1]);
});

test('bending stretches no face of a stem beyond what leaning it over does', () => {
  Object.keys(BUSHES).flatMap(edgesOf).forEach(([from, to]) => assert.ok(distanceBetween(bowed(from), bowed(to)) <= distanceBetween(from, to) * (1 + bend) + ROUNDING));
});

test('an upright stem never grows longer when it bends', () => {
  const heights = Array.from({ length: 200 }, (_, step) => step * 0.05);
  heights.slice(1).forEach((height, step) => assert.ok(distanceBetween(bowed([0, heights[step]!, 0]), bowed([0, height, 0])) <= height - heights[step]! + ROUNDING));
});

test('the woods feel the being once for every plant, and never once for every corner', () => {
  const plan = { recipe: FIRST_PLANET, seed: WORLD_SEED };
  assert.match(woodStateWgsl(plan), /partFrom\(frame\.walker\.xyz, foot, up\)/);
  assert.doesNotMatch(woodDrawWgsl(plan), /partFrom/);
});

test('bushes and low plants bend for the being, trees and stones stand firm', () => {
  const foot: Vec3 = [0, FIRST_PLANET.shape.radius, 0];
  const crownlessOf = (kind: string): number => {
    const lists = createWoodLists();
    lists.sort([{ middle: foot, reach: 9, plants: [{ wood: 'flowering thicket', kind, up: [0, 1, 0], foot, size: 1, wide: 1, full: 1, own: 0 }] }], [], { eye: [0, foot[1] + 2, 4], planes: [], detail: 1 }, models);
    return lists.plants()[CROWN_SLOT]!;
  };
  [...Object.keys(BUSHES), 'fern', 'lupin'].forEach((kind) => assert.equal(crownlessOf(kind), CROWNLESS.yields, kind));
  ['conifer', 'autumn', 'golden', 'boulder'].forEach((kind) => assert.equal(crownlessOf(kind), CROWNLESS.firm, kind));
});
