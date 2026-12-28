/** @central Holds the stream of the rift to its bed: its water never stands above the ground beside it, nobody drowns in it, the way down ends beside it, nothing grows under it, and it is mirrored only by those who stand near and above it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIRROR_SEEN, mirroringAt, riftMirror } from '../src/engine/gpu/salt-mirror.ts';
import { STREAM_MESH, streamMesh } from '../src/engine/mesh/roots/stream-mesh.ts';
import { planRoots, ROOTS, shapeRoots } from '../src/engine/world/index.ts';
import { isUnderWater, pastStream, RIFT_WATER, streamHalf, streamMiddle } from '../src/engine/world/roots/rift-water.ts';

const { stone } = shapeRoots();
const { level, deep, runs: [from, to] } = RIFT_WATER;
const groundUnder = (x: number, z: number): number => {
  let y = level + 6;
  while (y > level - 6 && stone(x, y, z) < 0) y -= 0.1;
  return y;
};
const alongIt = Array.from({ length: 40 }, (_, step) => from + ((to - from) * (step + 0.5)) / 40);

test('the banks stand above the water all along the stream', () => {
  for (const z of alongIt) for (const side of [-1, 1]) {
    const x = streamMiddle(z) + side * (streamHalf(z) + 7);
    assert.ok(groundUnder(x, z) > level, `the water would run out at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('the stream has water in its middle and can be waded', () => {
  const depths = alongIt.map((z) => level - groundUnder(streamMiddle(z), z));
  assert.ok(depths.filter((depth) => depth > 0.3).length > alongIt.length * 0.85, `only ${depths.filter((depth) => depth > 0.3).length} places hold water`);
  assert.ok(Math.max(...depths) < deep + 0.8);
});

test('the pool lies on the open floor, between the great root and the hole of the great cave', () => {
  assert.ok(to + STREAM_MESH.ends < ROOTS.heart[1] - 40);
  const { at: [x, , z] } = planRoots().way.points.at(-1)!;
  assert.ok(pastStream(x, z) < 45, 'whoever comes down the way does not find the pool');
});

test('nothing is sown under the water', () => {
  for (const z of alongIt) assert.ok(isUnderWater([streamMiddle(z), level - 0.4, z]));
  assert.ok(!isUnderWater([streamMiddle(-80) + 40, level + 1, -80]));
});

test('the strip of water covers the whole stream at one level', () => {
  const { corners, triangles } = streamMesh();
  assert.ok(triangles.every((corner) => corner * STREAM_MESH.floats < corners.length));
  assert.ok(corners.every(Number.isFinite));
});

test('the walls stand mirrored for whoever is near and above the stream, and for nobody else', () => {
  const beside = streamMiddle(-60) + streamHalf(-60) + 2;
  assert.equal(riftMirror([beside, level + 2, -60]).share, 1);
  assert.equal(mirroringAt(riftMirror([beside, level + 2, -60]).radius), 'rift');
  assert.equal(riftMirror([beside, level - 1, -60]).share, 0);
  assert.equal(riftMirror([beside, level + MIRROR_SEEN.rift.above[1], -60]).share, 0);
  assert.equal(riftMirror([beside, level + 2, 400]).share, 0);
});
