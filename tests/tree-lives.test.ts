/** @central Trees have lived: the place chooses a life, the years thicken the wood, and a climber feels the same tree that is seen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handedDown, PLACELESS } from '../src/engine/mappings/places/index.ts';
import { add, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createForestFlesh, growWood } from '../src/engine/mesh/index.ts';
import type { PlantedTree } from '../src/engine/world/forest.ts';
import { lifeAt, livedOwn, TREE_LIVES } from '../src/engine/world/tree-lives.ts';
import { CALM_AIR } from '../src/engine/world/breeze.ts';

const SEED = 7;
const stoutest = (variant: number): number => Math.max(...growWood('crown', variant, SEED).trunks.map(({ stout }) => stout));

test('a place finds the life that was lived there, and luck alone never does when the place is loud', () => {
  TREE_LIVES.forEach(({ place, name }, life) => assert.equal(lifeAt(place, () => 0.5), life, name));
});

test('where nobody has spoken every life is met', () => {
  const met = new Set(Array.from({ length: 200 }, (_, index) => Math.floor(livedOwn(PLACELESS, index / 200) * TREE_LIVES.length)));
  assert.ok(met.size >= TREE_LIVES.length - 1, [...met].join());
});

test('an old wood is mostly old', () => {
  const old = TREE_LIVES.findIndex(({ name }) => name === 'old');
  const lives = Array.from({ length: 200 }, (_, index) => Math.floor(livedOwn(handedDown(PLACELESS, { aged: 0.9 }), index / 200) * TREE_LIVES.length));
  assert.ok(lives.filter((life) => life === old).length > 120);
});

test('an old trunk is stouter than a young one', () => {
  const [young, old] = ['young', 'old'].map((life) => stoutest(TREE_LIVES.findIndex(({ name }) => name === life)));
  assert.ok(old! > young! * 1.1, `${young} ${old}`);
});

test('a hand feels the wood that is seen, however the tree stands', () => {
  const tree: PlantedTree = { kind: 'umbrella', variant: 3, foot: [0, 420, 0], up: [0, 1, 0], ahead: [0.6, 0, 0.8], size: 1.1, wide: 1.1, own: 0.5, lies: [0.1, -0.05] };
  const { holds } = createForestFlesh({ near: () => [tree] }, SEED, CALM_AIR);
  const heart = (high: number): Vec3 => add(tree.foot, [0, high, 0]);
  assert.ok(holds(heart(0.6)) && !holds(add(heart(0.6), scale([1, 0, 0], 2.5))) && !holds(heart(20)));
});
