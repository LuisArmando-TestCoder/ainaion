import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JUNGLE_LOOK, JUNGLE_WGSL } from '../src/engine/gpu/shaders/jungle.wgsl.ts';
import { bowAt, PLANT_GAITS } from '../src/engine/gpu/shaders/plant-motion.wgsl.ts';
import { CROWNLESS, woodDrawWgsl, woodStateWgsl } from '../src/engine/gpu/shaders/wood-plants.wgsl.ts';
import { createWoodLists } from '../src/engine/gpu/wood-lists.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { WOOD_KINDS, WOOD_MODELS, woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { PLANT_BENDING } from '../src/engine/world/plant-bending.ts';
import { JUNGLE, JUNGLE_KINDS } from '../src/engine/world/roots/jungle.ts';
import { isGiant } from '../src/engine/world/roots/jungle-trees.ts';
import { HABITAT } from '../src/engine/world/woodland/habitats.ts';

const LARGEST = 1.7;
const ROUNDING = 1e-4;
const CROWN_SLOT = 9;
const UP: Vec3 = [0, 1, 0];
const MOST_STRETCH = 1.45;
const LEAST_HEIGHT = 0.8;
const RIGID: ReadonlySet<string> = new Set(['stone', 'wetStone', 'boulder', 'stack', 'fallenOak']);
const PLAN = { recipe: FIRST_PLANET, seed: WORLD_SEED };
const YIELDING_WOODS = Object.entries(PLANT_BENDING).filter(([, { yields }]) => yields).map(([kind, { limber }]) => ({ kind, limber, slope: PLANT_GAITS.bush.parts }));
const STEMS = [...YIELDING_WOODS, { kind: 'jungle', limber: JUNGLE_LOOK.supple, slope: PLANT_GAITS.frond.parts }];
const { corners, triangles, models } = hurried(woodModelsPatiently());
const cornerAt = (index: number): Vec3 => [0, 1, 2].map((axis) => corners[index * SOLID_FLOATS + axis]! * LARGEST) as unknown as Vec3;
const edgesOf = (kind: string): readonly (readonly [Vec3, Vec3])[] => {
  const { firstIndex, indices } = models[WOOD_KINDS.indexOf(kind as never) * WOOD_MODELS.variants]!;
  return Array.from({ length: indices }, (_, at) => [cornerAt(triangles[firstIndex + at]!), cornerAt(triangles[firstIndex + (at % 3 === 2 ? at - 2 : at + 1)]!)] as const);
};

test('a bent stem keeps its foot and its length, and stays tall', () => {
  STEMS.forEach(({ kind, limber, slope }) => {
    const stem = Array.from({ length: 401 }, (_, step) => bowAt([0, step * 0.01, 0], [slope, 0, 0], UP, limber));
    const long = stem.slice(1).reduce((sum, at, step) => sum + distanceBetween(at, stem[step]!), 0);
    assert.deepEqual(stem[0], [0, 0, 0], kind);
    assert.ok(Math.abs(long - 4) < 0.01, `${kind} is ${long} metres long instead of 4`);
    stem.slice(1).forEach(([, high], step) => assert.ok(high / ((step + 1) * 0.01) > LEAST_HEIGHT, `${kind} is pressed flat`));
  });
});

test('what grows on the straight part of a bent stem turns with it and keeps its shape', () => {
  STEMS.forEach(({ kind, limber, slope }) => {
    const [one, other]: readonly [Vec3, Vec3] = [[1.2, limber + 0.1, 0.3], [-0.9, limber + 1.1, -0.6]];
    const [turnedOne, turnedOther] = [one, other].map((at) => bowAt(at, [slope, 0, 0], UP, limber)) as [Vec3, Vec3];
    assert.ok(Math.abs(distanceBetween(turnedOne, turnedOther) - distanceBetween(one, other)) < ROUNDING, kind);
  });
});

test('no face of a stem is smeared when its plant bends', () => {
  YIELDING_WOODS.forEach(({ kind, limber, slope }) => edgesOf(kind).forEach(([from, to]) => {
    const [bentFrom, bentTo] = [from, to].map((at) => bowAt(at, [slope, 0, 0], UP, limber)) as [Vec3, Vec3];
    assert.ok(distanceBetween(bentFrom, bentTo) <= distanceBetween(from, to) * MOST_STRETCH + ROUNDING, `${kind} by ${distanceBetween(bentFrom, bentTo) / distanceBetween(from, to)}`);
  }));
});

test('nothing in the woods shrinks before the being or the lens', () => {
  assert.match(woodDrawWgsl(PLAN), /hidesBeing/);
  assert.doesNotMatch(woodDrawWgsl(PLAN), /roomLeftAt/);
});

test('the bark of a giant stays where it grew: its grain is no offset, and no giant yields', () => {
  assert.match(JUNGLE_WGSL, /let body = \(in\.at \+ select\(in\.out, vec3f\(0\.0\), isBark\)\) \* size;/);
  const uses = JUNGLE_WGSL.split('\n').filter((line) => line.includes('in.out'));
  uses.forEach((line) => assert.match(line, /isBark/, line));
  JUNGLE_KINDS.filter(isGiant).forEach((kind) => assert.equal(JUNGLE[kind].yields, false, kind));
});

test('every palm stands as firm as a tree', () => {
  assert.equal(PLANT_BENDING.goldenCane.yields, false);
  assert.equal(JUNGLE.fern.yields, false);
  assert.ok(JUNGLE.fern.stem);
});

test('every kind of plant that is sown says whether it yields', () => {
  const sown = Object.values(HABITAT).flatMap(({ sown: kinds }) => Object.keys(kinds));
  const silent = [...new Set(sown)].filter((kind) => !(kind in PLANT_BENDING) && !RIGID.has(kind));
  assert.deepEqual(silent, []);
  Object.entries({ ...PLANT_BENDING, ...JUNGLE }).forEach(([kind, { yields }]) => assert.equal(typeof yields, 'boolean', kind));
});

test('no plant shrinks, folds or is thrown aside corner by corner in the jungle', () => {
  assert.match(JUNGLE_WGSL, /bowAt\(spun \+ gust, bend, UPWARD, supple\)/);
  assert.doesNotMatch(JUNGLE_WGSL, /roomLeftAt|clearsSight/);
});

test('the woods feel the being once for every plant, and never once for every corner', () => {
  assert.match(woodStateWgsl(PLAN), /partOver\(frame\.walker\.xyz, foot, up,/);
  assert.doesNotMatch(woodDrawWgsl(PLAN), /partFrom|partOver/);
});

test('bushes and low plants bend for the being, trees, palms and stones stand firm', () => {
  const foot: Vec3 = [0, FIRST_PLANET.shape.radius, 0];
  const crownlessOf = (kind: string): number => {
    const lists = createWoodLists();
    lists.sort([{ middle: foot, reach: 9, plants: [{ wood: 'flowering thicket', kind, up: [0, 1, 0], foot, size: 1, wide: 1, full: 1, own: 0 }] }], [], { eye: [0, foot[1] + 2, 4], planes: [], detail: 1 }, models);
    return lists.plants()[CROWN_SLOT]!;
  };
  YIELDING_WOODS.forEach(({ kind }) => assert.equal(crownlessOf(kind), CROWNLESS.yields, kind));
  ['conifer', 'autumn', 'golden', 'goldenCane', 'boulder'].forEach((kind) => assert.equal(crownlessOf(kind), CROWNLESS.firm, kind));
});
