/** @central Every place the menu names is what its name says. These tests ask the signs of verify/place-signs.ts of every landmark of Voluna that the menu can lead to, also after the being has stepped aside for a trunk, and hold that the misty coast looks out over the water. scripts/verify-lands.mjs asks the same of the whole menu in the real page. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, hurried, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createWoods, VOLUNA_LANDMARKS, WORLD_SEED } from '../src/engine/world/index.ts';
import { FREE_SPOT, freeSpotNear, isFreeSpot, landmarksPatiently } from '../src/app/voluna-outlooks.ts';
import { volunaSigns } from '../verify/place-signs.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const LEAST = 1;
const LAKE_AHEAD = [60, 120, 200] as const;
const plan = { recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED };
const { radius } = plan.recipe.shape;
const named = plan.recipe.places(WORLD_SEED);
const landmarks = hurried(landmarksPatiently(plan));
const signs = volunaSigns(plan, named);

test('every landmark of the menu lands where it is named', () => {
  const planet = buildPlanet(WORLD_SEED, plan.recipe);
  const woods = createWoods(planet, { isClear: (up, metres) => plan.recipe.trails!.isClearOfBridges(up, metres, WORLD_SEED), pathMetres: () => Infinity });
  for (const kind of VOLUNA_LANDMARKS) {
    assert.ok(landmarks[kind].length >= LEAST, `the world holds no ${kind}`);
    for (const [index, { up }] of landmarks[kind].entries()) {
      for (const plot of woods.plotsNear(up, FREE_SPOT.grown)) woods.plotAt(plot, 'standing');
      const stands = freeSpotNear(up, radius, (each) => isFreeSpot(planet, woods, each));
      assert.ok(signs[kind](scale(stands, radius)), `${kind} ${index} is no ${kind}`);
    }
  }
});

test('the named places of Voluna are what they are called', () => {
  for (const place of ['jungle', 'giant-forest', 'prairie', 'salt'] as const) assert.ok(signs[place](named[place]!.up), place);
});

test('the misty coast looks out over the great lake', () => {
  const isLake = (up: Vec3): boolean => plan.recipe.cover.salt.some(({ measure }) => measure(up, WORLD_SEED) > 0.5);
  for (const { up, toward } of landmarks['misty-coast']) {
    assert.ok(!isLake(up), 'one stands on the shore and not in the lake');
    for (const metres of LAKE_AHEAD) assert.ok(isLake(normalize(add(scale(up, radius), scale(toward, metres)))), `no lake ${metres} m ahead`);
  }
});
