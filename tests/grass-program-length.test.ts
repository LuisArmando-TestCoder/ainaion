/** @central The program that sows the blades stays short enough for every graphics card. Written out in full, one of 451 thousand letters was still built by the software card and one of 489 thousand took the whole card down, so no planet may pass LONGEST. A noise asked in a loop counts once, and so does an answer that is kept instead of asked again. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { FIRST_PLANET, GRASS_LAYERS, layoutOf, WORLD_SEED } from '../src/engine/world/index.ts';
import { unrolledLength } from './support/unrolled-length.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const LONGEST = 450e3;

for (const [name, recipe] of Object.entries({ first: FIRST_PLANET, voluna: VOLUNA_OF_THE_WORLD })) {
  test(`the program that sows the blades stays short on ${name}`, () => {
    for (const layer of GRASS_LAYERS) {
      const length = unrolledLength(grassScatterWgsl({ recipe, seed: WORLD_SEED }, layoutOf(layer, recipe.shape.radius)), 'scatter');
      assert.ok(length > 50e3 && length < LONGEST, `${length} letters, ${LONGEST} at most`);
    }
  });
}
