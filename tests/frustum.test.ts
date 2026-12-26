import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aheadPlane, sidePlanes, sphereTouches } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';

const viewProjection = multiply(perspectiveReversedInfinite(1, 16 / 9, 0.05), lookAt([0, 0, 0], [0, 0, -1], [0, 1, 0]));
const planes = sidePlanes(viewProjection);

test('a sphere in front of the camera is inside the frustum', () => {
  assert.ok(sphereTouches(planes, [0, 0, -50], 1));
});

test('a sphere behind the camera is culled', () => {
  assert.equal(sphereTouches(planes, [0, 0, 50], 1), false);
});

test('a sphere far off to the side is culled, and kept once its radius reaches into view', () => {
  assert.equal(sphereTouches(planes, [200, 0, -50], 1), false);
  assert.ok(sphereTouches(planes, [200, 0, -50], 180));
});

test('a wide sphere behind the camera slips between the side planes, and the plane ahead culls it', () => {
  assert.ok(sphereTouches(planes, [0, 0, 40], 30));
  assert.equal(sphereTouches([...planes, aheadPlane(viewProjection)], [0, 0, 40], 30), false);
  assert.ok(sphereTouches([...planes, aheadPlane(viewProjection)], [0, 0, 20], 30));
});
