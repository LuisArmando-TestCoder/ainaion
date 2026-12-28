/** @central Holds the shadows of the rift to the stone: only stone under the rim casts, and nothing that stands between the being and the sun is left out of the pictures. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castsStone, shadesWithin } from '../src/engine/gpu/stone-shade.ts';
import { TREE_SHADE } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';

const being: Vec3 = [10, -140, 30];
const sun = normalize([0.4, 0.8, 0.2]);

test('stone between the being and the sun casts into both pictures, however high it hangs', () => {
  for (const reach of TREE_SHADE.reaches) for (const metres of [5, 60, 200]) assert.ok(shadesWithin(add(being, scale(sun, metres)), 12, being, sun, reach));
});

test('stone far aside of the sun is left out', () => {
  assert.ok(!shadesWithin(add(being, [400, 0, 0]), 12, being, sun, TREE_SHADE.reaches[1]));
  assert.ok(!shadesWithin(add(being, [90, -20, 0]), 12, being, sun, TREE_SHADE.reaches[0]));
});

test('the plateau casts no stone shade, the walls and arches do', () => {
  assert.ok(castsStone({ centre: [0, 0, 0] }));
  assert.ok(!castsStone({ centre: [0, GORGE.rim, 0] }));
});
