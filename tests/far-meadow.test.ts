import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sightWgsl, type SightShape } from '../src/engine/gpu/shaders/sight.wgsl.ts';
import { FLOWERS, FULL_BLOOM } from '../src/engine/world/flora.ts';
import { GRASS_LAYERS } from '../src/engine/world/grass-field.ts';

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
