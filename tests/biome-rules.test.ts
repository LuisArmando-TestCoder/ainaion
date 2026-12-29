/** @central Holds that the rules of every biome agree with one another, and that what is really sown keeps them: the trees and stones of the first planet and the garden round the tree of light. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIOME_RULES, RULES_STILL_OWED } from '../src/engine/world/biome-rules.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { clearOfGrounds, createForest, MEADOW_WOOD } from '../src/engine/world/forest.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { collisionsIn, type Placed, problemsOf } from '../src/engine/world/placement-rules.ts';
import { createRocks, STONE_FIELDS } from '../src/engine/world/rocks.ts';
import { crystals, LIGHT_GARDEN, lotuses } from '../src/engine/world/roots/light-tree.ts';

const DRY = { slope: 0, wet: 0, light: 1 } as const;
const LARGEST_OWED = 8;

test('the rules of no biome contradict each other', () => {
  assert.deepEqual(problemsOf(BIOME_RULES), []);
});

test('no place is both ruled and owed its rules, and the list of what is owed only shrinks', () => {
  assert.equal(RULES_STILL_OWED.length, LARGEST_OWED);
  assert.deepEqual(RULES_STILL_OWED.filter((place) => place in BIOME_RULES), []);
});

test('the trees and the stones of the first planet stand by their rules', () => {
  const planet = buildPlanet(20261219);
  const isClear = clearOfGrounds(planet);
  const wood = createForest(planet, isClear);
  wood.plantFrom(FIRST_HOME, 300);
  for (const { trees } of wood.plots()) {
    assert.deepEqual(collisionsIn(MEADOW_WOOD, trees.map(({ kind, foot, size }): Placed => ({ kind, spot: foot, ground: DRY, size }))), []);
  }
  const stones = createRocks(planet, isClear).all.map(({ foot, reach }): Placed => ({ kind: 'stone', spot: foot, ground: DRY, size: reach }));
  assert.deepEqual(collisionsIn(STONE_FIELDS, stones), []);
});

test('the lotuses and the crystals round the tree of light stand by their rules', () => {
  const garden = [
    ...lotuses().map(({ at }): Placed => ({ kind: 'lotus', spot: at, ground: { ...DRY, wet: 1 }, size: 1 })),
    ...crystals().map(({ foot }): Placed => ({ kind: 'crystal', spot: foot, ground: DRY, size: 1 })),
  ];
  assert.deepEqual(collisionsIn(LIGHT_GARDEN, garden), []);
});
