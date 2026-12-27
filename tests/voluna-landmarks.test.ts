/** @central Every landmark of the menu is found in the world and can be stood before. These tests hold that each spot is dry, open and looks along the ground at what it is named for, that every bridge and fall of the world is among them, and that the same world always gives the same ones. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, hurried, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createWoods, heightOf, volunaAt, VOLUNA_LANDMARKS, WORLD_SEED } from '../src/engine/world/index.ts';
import { assertShortSteps } from './support/short-steps.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';
import { FREE_SPOT, freeSpotNear, isFreeSpot, landmarksPatiently } from '../src/app/voluna-outlooks.ts';

const DRY_METRES = 1;
const BUDGET = { landmarks: 250, riversAndPaths: 1800 } as const;
const recipe = VOLUNA_OF_THE_WORLD;
const foot = RIFT_OF_THE_WORLD.up;
const plan = { recipe, seed: WORLD_SEED };
const landmarks = hurried(landmarksPatiently(plan));
const heightAt = heightOf(recipe);
const standing = (up: Vec3): number => heightAt(...scale(up, recipe.shape.radius), WORLD_SEED);

test('every landmark is dry ground under an open sky, and looks along the ground', () => {
  for (const kind of VOLUNA_LANDMARKS) {
    for (const [index, { up, toward, above }] of landmarks[kind].entries()) {
      const name = `${kind} ${index}`;
      assert.ok([...up, ...toward, above!].every(Number.isFinite), name);
      assert.ok(Math.abs(length(up) - 1) < 1e-6 && Math.abs(length(toward) - 1) < 1e-6 && Math.abs(dot(up, toward)) < 1e-6, `${name} looks along the ground`);
      assert.ok((recipe.rivers!.riverAt(up, WORLD_SEED)?.toBank ?? Infinity) >= DRY_METRES, `${name} stands in a river`);
      assert.ok(Math.abs(above! - standing(up)) < 1, `${name} stands on the ground`);
    }
  }
});

test('the bridges and falls of the world are all there, seen from before them', () => {
  const bridges = recipe.trails!.bridgesOf(WORLD_SEED);
  const kinds = ['fortress', 'stone-bridge', 'arched-bridge', 'railed-bridge', 'plank-bridge'] as const;
  assert.equal(kinds.reduce((sum, kind) => sum + landmarks[kind].length, 0), bridges.length);
  for (const { up, toward } of kinds.flatMap((kind) => landmarks[kind])) {
    const nearest = bridges.toSorted((one, other) => distanceBetween(one.up, up) - distanceBetween(other.up, up))[0]!;
    assert.ok(dot(normalize(tangentPart(sub(nearest.up, up), up)), toward) > 0.9, `${nearest.level.name} is ahead`);
  }
  assert.equal(landmarks.waterfall.length, recipe.rivers!.fallsOf(WORLD_SEED).length);
});

test('a taken spot gives way to the nearest free one, and a free spot is kept', () => {
  const { radius } = recipe.shape;
  assert.equal(freeSpotNear(foot, radius, () => true), foot);
  const aside = distanceBetween(freeSpotNear(foot, radius, (up) => distanceBetween(up, foot) * radius > 3), foot) * radius;
  assert.ok(aside > 3 && aside < 5, `${aside} m aside`);
});

test('every landmark has a spot near it with no trunk against the body and no water under it', () => {
  const planet = buildPlanet(WORLD_SEED, recipe);
  const woods = createWoods(planet, { isClear: (up, metres) => recipe.trails!.isClearOfBridges(up, metres, WORLD_SEED), pathMetres: () => Infinity });
  for (const kind of VOLUNA_LANDMARKS) {
    for (const [index, { up }] of landmarks[kind].entries()) {
      for (const plot of woods.plotsNear(up, FREE_SPOT.grown)) woods.plotAt(plot, 'standing');
      const spot = freeSpotNear(up, recipe.shape.radius, (each) => isFreeSpot(planet, woods, each));
      assert.ok(isFreeSpot(planet, woods, spot), `${kind} ${index} has no room to stand`);
    }
  }
});

test('the same world always holds the same landmarks', () => {
  assert.deepEqual(hurried(landmarksPatiently(plan)), landmarks);
});

test('the landmarks, the rivers and the paths are found in steps so short that no picture waits for them', () => {
  assertShortSteps('landmarks', () => landmarksPatiently(plan), BUDGET.landmarks);
  assertShortSteps('rivers and paths', () => volunaAt(RIFT_OF_THE_WORLD).trails!.layPatiently(WORLD_SEED), BUDGET.riversAndPaths);
});
