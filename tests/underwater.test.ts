/** @central The sea does not vanish when seen from below: both the pass that draws the sky and the one that puts the picture together treat a pixel whose lens point is under water as being in the water, and a view from below never skips the surface. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const IN_WATER = /length\(lens\) < SEA_RADIUS/;

test('the sky and the final picture both know when the lens is under water', () => {
  for (const name of ['sky', 'composite']) assert.match(SHADERS[name]!, IN_WATER, `${name} ignores the water around the lens`);
  assert.match(SHADERS.composite!, /if \(limit > ceiling\) \{\s*light = undersideOfTheSea\(/, 'the surface is not drawn from below');
});

test('the waterline is found where the ray leaves the lens, so it sweeps across the picture', () => {
  for (const name of ['sky', 'composite']) assert.match(SHADERS[name]!, /let lens = origin \+ direction \* lensMetres\(origin, direction\)/, name);
});
