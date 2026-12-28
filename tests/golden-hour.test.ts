/** @central Holds the lights of the low sun to their hour and place: the mist on still water comes at the golden hour alone and only to a planet whose recipe asks for it, a lake is looked for before the mist is drawn, and the lamps of a tower are kindled only once the sun is low. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goldenMistWgsl } from '../src/engine/gpu/shaders/golden-mist.wgsl.ts';
import type { Plane } from '../src/engine/math/frustum.ts';
import { scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { goldenHour, LIT_WINDOWS } from '../src/engine/techniques/index.ts';
import { buildPlanet, WORLD_SEED } from '../src/engine/world/index.ts';
import { mostOf } from '../src/engine/world/planet-recipe.ts';
import { createLakeSeen } from '../src/engine/world/woodland/coast-seen.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const voluna = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const first = buildPlanet(WORLD_SEED);
const { radius } = voluna.recipe.shape;
const SPOTS = 4000;
const ups = Array.from({ length: SPOTS }, (_, index): Vec3 => {
  const y = 1 - (2 * index + 1) / SPOTS;
  const wide = Math.sqrt(1 - y * y);
  return [wide * Math.cos(index * 2.399963), y, wide * Math.sin(index * 2.399963)];
});
const EVERYWHERE: readonly Plane[] = [];

test('the mist on the water comes with the low sun and is gone by day and by night', () => {
  assert.equal(goldenHour(0.1), 1);
  for (const height of [-1, -0.4, -0.1, 0.38, 0.7, 1]) assert.equal(goldenHour(height), 0, `sun at ${height}`);
});

test('only a planet whose recipe asks for the golden mist gets one', () => {
  assert.ok(goldenMistWgsl(voluna));
  assert.equal(goldenMistWgsl(first), undefined);
  const seesLake = createLakeSeen(first);
  assert.ok(ups.slice(0, 40).every((up) => !seesLake(scale(up, first.recipe.shape.radius), EVERYWHERE)));
});

test('whoever stands on a lake has it before them, and from far out in space nobody does', () => {
  const seesLake = createLakeSeen(voluna);
  const onLake = ups.filter((up) => mostOf(voluna.recipe.cover.salt, up, voluna.seed) > 0.5);
  assert.ok(onLake.length > 0);
  for (const up of onLake.slice(0, 40)) {
    assert.ok(seesLake(scale(up, radius + 2), EVERYWHERE));
    assert.ok(!seesLake(scale(up, radius * 3), EVERYWHERE));
  }
});

test('the lamps are kindled while the sun sinks, never the other way round', () => {
  const [unlit, lit] = LIT_WINDOWS.kindled;
  assert.ok(lit < unlit && lit > 0 && unlit < 0.3);
});
