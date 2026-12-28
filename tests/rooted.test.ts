/** @central No blade hovers. The foot of every blade is held against the very triangles that are drawn as its ground (for the land of roots, `tests/roots.test.ts` does the same), and no shader may lift a foot along with the heap of its tress. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/index.ts';
import { loadCavePatiently } from '../src/engine/mesh/index.ts';
import { CAVE_VERTEX_BYTES } from '../src/engine/mesh/cave/cave-mesh.ts';
import { packedSlope, rootedLift, slopeIn, slopeOf } from '../src/engine/world/rooted.ts';
import { hoveringShare, isRooted, trianglesOf } from './support/hovering.ts';

const SHADERS = 'src/engine/gpu/shaders';

test('in the first cave the blades stand in the rock that is drawn', () => {
  const { rock: { vertices, triangles, tiles }, meadow } = hurried(loadCavePatiently());
  const order = tiles.flatMap(({ first, count, baseVertex }) => Array.from(triangles.subarray(first, first + count), (corner) => corner + baseVertex));
  isRooted(hoveringShare(meadow.tufts, trianglesOf(new Float32Array(vertices), CAVE_VERTEX_BYTES / 4, order)), 'in the cave');
});

test('the slope of a triangle comes back out of the one number it is packed into', () => {
  const slope = slopeOf([0, 0, 0], [1, 0.7, 0], [0, -1.3, 1]);
  slopeIn(Math.fround(packedSlope(slope))).forEach((share, axis) => assert.ok(Math.abs(share - [0.7, -1.3][axis]!) < 0.005));
  assert.deepEqual(slopeIn(packedSlope([0, 0])).map(Math.abs), [0, 0]);
});

test('a heap lifts the tip of a blade by its whole height and never the foot', () => {
  assert.equal(rootedLift(1, 0.3, 0.05), 0.3);
  for (const heap of [0, 0.1, 0.3]) assert.equal(rootedLift(0, heap, 0.05), -0.05);
  const lifts = [0, 0.25, 0.5, 0.75, 1].map((level) => rootedLift(level, 0.3, 0.02));
  assert.deepEqual(lifts, lifts.toSorted((one, other) => one - other));
});

test('no shader moves a whole plant up by the heap of its tress', () => {
  const lifting = readdirSync(SHADERS).filter((name) => /(direction|up) \* [^;]*\.heaps/.test(readFileSync(`${SHADERS}/${name}`, 'utf8')));
  assert.deepEqual(lifting, []);
});
