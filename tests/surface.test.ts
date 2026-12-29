/** @central Feeling for a wall. The point, the gap and the way a surface looks are right from any side and in any direction, a pebble does not turn them, a rock that hangs overhead counts where a ground says it is solid, and every finger folds just as far as the surface under it is deep. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fingerDepth, fingerFold, reachOfFinger, restingHand, type FingerDepths } from '../src/engine/body/finger-rest.ts';
import { FINGERS } from '../src/engine/body/hand-rig.ts';
import { distanceBetween, dot, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createFeel, gapToward, solidIn } from '../src/engine/physics/surface.ts';

const FAR = 0.4;
const DIRECTIONS: readonly Vec3[] = [[1, 0, 0], [0, -1, 0], [0, 1, 0], [0.6, 0, -0.8], [0.36, 0.48, 0.8]];
const CLOSE = 0.003;

for (const looks of DIRECTIONS) {
  test(`a flat wall that lies toward ${looks.join(', ')} is felt where it is`, () => {
    const met = createFeel((point) => dot(point, looks) > FAR)([0, 0, 0], looks, 1);
    assert.ok(met && Math.abs(met.gap - FAR) < CLOSE);
    assert.ok(distanceBetween(met.at, scale(looks, FAR)) < CLOSE);
    assert.ok(dot(met.normal, looks) < -0.999);
  });
}

test('a slanting wall is felt to slant', () => {
  const across = normalize([1, 0, 0.5]);
  const met = createFeel((point) => dot(point, across) > FAR)([0, 0, 0], [1, 0, 0], 1);
  assert.ok(met && dot(met.normal, across) < -0.99);
});

test('an edge too narrow for a palm is no surface', () => {
  assert.equal(createFeel(([x, y, z]) => x > FAR && Math.abs(y) < 0.02 && Math.abs(z) < 0.02)([0, 0, 0], [1, 0, 0], 1), null);
});

test('nothing is felt beyond the reach, nor from inside the stone', () => {
  assert.equal(gapToward((point) => point[0] > FAR, [0, 0, 0], [1, 0, 0], FAR / 2), null);
  assert.equal(gapToward((point) => point[0] > FAR, [1, 0, 0], [1, 0, 0], 1), null);
});

test('a ground with storeys says itself what is solid', () => {
  const roof = (point: Vec3): boolean => point[1] > 12;
  const under = (): never => assert.fail('the ground under the point was asked');
  assert.equal(solidIn({ under, isSolid: roof })([0, 13, 0]), true);
  assert.equal(solidIn({ under, isSolid: roof })([0, 11, 0]), false);
});

for (const finger of FINGERS) {
  test(`the ${finger} folds until its flesh meets what lies under it, and without a leap`, () => {
    const { least, most } = reachOfFinger(finger);
    const flat = Object.fromEntries(FINGERS.map((each) => [each, reachOfFinger(each).least])) as FingerDepths;
    let before = fingerFold(finger, least);
    for (let deep = least; deep <= most; deep += 0.002) {
      assert.ok(Math.abs(fingerDepth(finger, restingHand({ ...flat, [finger]: deep })) - deep) < 0.004, `${(deep * 100).toFixed(1)} cm deep`);
      const fold = fingerFold(finger, deep);
      assert.ok(fold.every((bend, joint) => Math.abs(bend - before[joint]!) < 0.5));
      before = fold;
    }
  });
}
