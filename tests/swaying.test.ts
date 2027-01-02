import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createGivingWood, laidThrough, type Breeze, givesAlong, SWAY_LAYERS, swayedBy, SWAYING_WGSL, swaySeen, tipGives } from '../src/engine/mappings/swaying/index.ts';
import { distanceBetween, length, type Vec3 } from '../src/engine/math/vec3.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { growTree } from '../src/engine/mesh/forest/tree-model.ts';
import { createBody } from '../src/engine/mesh/roots/plant-body.ts';
import { limbsOfModel, WOOD_KINDS, WOOD_MODELS, woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { LEAF_FLOATS, SOLID_FLOATS, SWAYS_GIVES } from '../src/engine/mesh/woodland/parts.ts';
import { TREE_KINDS } from '../src/engine/world/forest.ts';

const GALE = 0.9;
const SEED = 7;
const WOODY = ['oldTree', 'golden', 'conifer', 'autumn', 'crimsonOak', 'amberOak'] as const;
const gale = (beat: number, away = 1): Breeze => ({ toward: [1, 0, 0], up: [0, 1, 0], strength: GALE, beat, seen: swaySeen(GALE, away) });
const beats = Array.from({ length: 200 }, (_, step) => step * 0.37);
const most = (gives: number, away?: number): number => Math.max(...beats.map((beat) => length(swayedBy([1, 6, 2], gives, gale(beat, away)))));

test('the trunk of every grown tree stands still, on both planets', () => {
  TREE_KINDS.forEach((kind) => growTree(kind, 0, SEED).tubes.filter(({ made }) => made === 'trunk' || made === 'root').forEach((tube) => assert.equal(tube.gives(1), 0, kind)));
  WOODY.forEach((kind) => {
    const [trunk, ...boughs] = limbsOfModel(WOOD_KINDS.indexOf(kind) * WOOD_MODELS.variants);
    assert.equal(trunk!.gives(1), 0, kind);
    assert.ok(boughs.some(({ gives }) => gives(1) > 0), `no bough of ${kind} moves`);
  });
  assert.deepEqual(swayedBy([0, 5, 0], 0, gale(3)), [0, 0, 0]);
});

test('leaves give nearly as much as the thinnest wood that bears them, and what sits on a trunk gives nothing', () => {
  const { models, leaves, corners } = hurried(woodModelsPatiently());
  WOODY.forEach((kind) => {
    const model = WOOD_KINDS.indexOf(kind) * WOOD_MODELS.variants;
    const { firstLeaf, leaves: count, firstCorner } = models[model]!;
    const leafGives = Array.from({ length: count }, (_, leaf) => Math.floor(leaves[(firstLeaf + leaf) * LEAF_FLOATS + 11]!) / SWAYS_GIVES.perMetre);
    const cornerGives = Array.from({ length: models[model + 1]!.firstCorner - firstCorner }, (_, corner) => corners[(firstCorner + corner + 1) * SOLID_FLOATS - 1]!);
    const mostOf = (all: readonly number[]): number => all.reduce((high, gives) => Math.max(high, gives), 0);
    assert.ok(mostOf(leafGives) > 0.9 * mostOf(cornerGives) && mostOf(cornerGives) > 0, kind);
    assert.ok(leafGives.some((gives) => gives === 0), `no moss of ${kind} rests`);
  });
});

test('stiffness comes from the shape: the stout stand, the slender bend, and every child goes with its parent', () => {
  assert.equal(tipGives({ metres: 17, girth: 1.15, stance: 'stands' }), 0);
  assert.ok(tipGives({ metres: 3, girth: 0.02, stance: 'stands' }) > 0.1, 'a sapling stands like an old giant');
  assert.ok(tipGives({ metres: 2, girth: 0.01, stance: 'reaches' }) > tipGives({ metres: 2, girth: 0.05, stance: 'reaches' }));
  const wood = createGivingWood();
  const line = (from: Vec3, to: Vec3, girth: number) => laidThrough([0, 0.25, 0.5, 0.75, 1].map((share): Vec3 => [0, 1, 2].map((axis) => from[axis]! + (to[axis]! - from[axis]!) * share) as unknown as Vec3), [girth, girth, girth, girth, girth]);
  wood.limb(line([0, 0, 0], [0, 10, 0], 0.5), 'stands');
  const bough = wood.limb(line([0, 8, 0], [6, 9, 0], 0.1), 'reaches');
  const branch = wood.limb(line([4.5, 8.75, 0], [4.5, 9, 2], 0.03), 'reaches');
  assert.equal(bough(0), 0);
  assert.ok(Math.abs(branch(0) - bough(0.75)) < 1e-3, 'a branch is torn from its bough');
  assert.ok(branch(1) > branch(0));
  assert.deepEqual([0, 0.5, 1].map(givesAlong({ metres: 2, girth: 0.01, stance: 'reaches', from: 0.2 })).map((gives) => gives >= 0.2), [true, true, true]);
});

test('each layer of the wind dies down where it would move less than a pixel, the smallest first, and never jumps', () => {
  const metres = Array.from({ length: 900 }, (_, step) => step);
  SWAY_LAYERS.forEach((_, layer) => {
    const seen = metres.map((away) => swaySeen(GALE, away)[layer]!);
    seen.slice(1).forEach((share, before) => assert.ok(share <= seen[before]! && seen[before]! - share < 0.08));
    assert.equal(seen.at(-1), 0);
  });
  const goneAt = SWAY_LAYERS.map((_, layer) => metres.find((away) => swaySeen(GALE, away)[layer] === 0)!);
  assert.deepEqual(goneAt, [...goneAt].sort((one, other) => other - one));
  assert.ok(most(0.6, 2) > most(0.6, 200));
});

test('more give means more motion, and neighbours on a limb never come apart', () => {
  [0.05, 0.1, 0.2, 0.4, 0.8].reduce((before, gives) => {
    assert.ok(most(gives) > before);
    return most(gives);
  }, 0);
  beats.forEach((beat) => {
    const [one, other] = [swayedBy([2, 7, 1], 0.3, gale(beat)), swayedBy([2.05, 7, 1], 0.303, gale(beat))];
    assert.ok(distanceBetween(one, other) < 0.02);
  });
});

test('a plant without wood keeps swaying by its own measure, and wood is asked only for a tree', () => {
  const leaf = { at: [0, 1, 0], along: [1, 0, 0], normal: [0, 1, 0], long: 0.2, wide: 0.1, paint: { matter: 'leaf', sways: 0.5 } } as const;
  const swaysIn = (givesAt?: (at: Vec3) => number): number => {
    const body = createBody(givesAt);
    body.leaf(leaf);
    return new Int8Array(body.packed().vertices)[27]!;
  };
  assert.equal(swaysIn(), Math.round(0.5 * 127));
  assert.ok(swaysIn(() => 1) > swaysIn(() => 0));
});

const shadersIn = (folder: string): readonly string[] => readdirSync(folder).filter((file) => file.endsWith('.ts')).map((file) => join(folder, file));
const BENDS_WHOLE = /\b(metresUp|height|share|tall) \* (metresUp|height|share|tall)\b/;

test('no shader bends a whole tree by its height: wood moves only through swayedBy', () => {
  const swaying = shadersIn('src/engine/gpu/shaders').filter((file) => readFileSync(file, 'utf8').includes('SWAYING_WGSL'));
  assert.ok(swaying.length >= 5);
  swaying.forEach((file) => readFileSync(file, 'utf8').split('\n').filter((line) => /wind|lean|bent|sway/.test(line)).forEach((line) => assert.doesNotMatch(line, BENDS_WHOLE, file)));
  assert.match(SWAYING_WGSL, /if \(gives <= 0\.0\)/);
});
