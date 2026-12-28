import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sightWgsl, type SightShape } from '../src/engine/gpu/shaders/sight.wgsl.ts';
import { FLOWERS, FULL_BLOOM } from '../src/engine/world/flora.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { CLUMPS, GRASS_LAYERS, layoutOf } from '../src/engine/world/grass-field.ts';
import { TURF_NIGHT } from '../src/engine/world/silk.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const PLAN = { recipe: VOLUNA_OF_THE_WORLD, seed: 7 };
const FAR_CLUMPS = layoutOf(CLUMPS, VOLUNA_OF_THE_WORLD.shape.radius);

const SHAPE: SightShape = { radii: [1], reaches: [30], each: 64, vectors: 3, argsEach: 4, casts: true };

test('what has faded from the lens is dropped before it costs a vertex, in the picture and in its shade', () => {
  const [bare, faded] = [sightWgsl(SHAPE), sightWgsl({ ...SHAPE, goneFrom: 24 })];
  const dropped = faded.indexOf('frame.camera.xyz) > 24.0000');
  assert.ok(dropped > 0 && !bare.includes('> 24.0000'));
  assert.ok(dropped < faded.indexOf('if (inPicture(root'));
});

test('every meadow layer fades before the distance at which it is no longer scattered', () => {
  for (const { name, cameraFadeEnd, visibleFrom, fadeEnd } of [...GRASS_LAYERS, FLOWERS]) assert.ok(visibleFrom >= cameraFadeEnd + fadeEnd, name);
});

test('a flower is a light mesh by the time its petals have closed for the lens', () => {
  assert.ok(FULL_BLOOM.lensWithin < FULL_BLOOM.lensGone);
});

test('far clumps stand evenly enough to leave no hole, and none is dropped to save detail', () => {
  const farthestApart = CLUMPS.spacing * (1 + CLUMPS.strays!);
  assert.ok(CLUMPS.width * CLUMPS.swells!.widens > farthestApart);
  assert.doesNotMatch(grassScatterWgsl(PLAN, FAR_CLUMPS), /unitOf\(traits\) > .*frame\.tree\.w/);
});

test('by night the ground takes the tint of the grass that stands on it', () => {
  const tint = TURF_NIGHT.tint.map((channel) => channel.toFixed(1)).join('\\d*, ').replaceAll('.', '\\.');
  for (const shader of [grassDrawWgsl(PLAN, FAR_CLUMPS), terrainWgsl(PLAN)]) assert.match(shader, new RegExp(tint));
});
