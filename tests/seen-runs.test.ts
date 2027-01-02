/** @central Holds that whatever is sent once and drawn in many pictures is drawn in each exactly where it reaches into that whole picture, whatever the shape of the window. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ballRound, ballsOfRows, posedBall, seenRuns } from '../src/engine/gpu/seen-runs.ts';
import { lookAt, multiply, perspectiveReversedInfinite, type Mat4 } from '../src/engine/math/mat4.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';

const TALL = Math.PI / 3;
const AWAY = 50;
const WINDOWS = [0.4, 1, 1.78, 3.6];
const picture = (aspect: number): { viewProjection: Mat4 } => ({ viewProjection: multiply(perspectiveReversedInfinite(TALL, aspect, 0.1), lookAt([0, 0, 0], [0, 0, -1], [0, 1, 0])) });
const ballAt = (middle: Vec3, reach = 1): { middle: Vec3; reach: number } => ({ middle, reach });
const rowsSeen = (aspect: number, balls: readonly { middle: Vec3; reach: number }[]): readonly number[] => seenRuns(picture(aspect), balls).flatMap(({ first, count }) => Array.from({ length: count }, (_, at) => first + at));

test('a thing at any edge or corner is drawn while a part of it reaches in, in a window of any shape', () => {
  for (const aspect of WINDOWS) {
    const up = Math.tan(TALL / 2) * AWAY;
    const aside = up * aspect;
    const sides: readonly Vec3[] = [[aside, 0, 0], [-aside, 0, 0], [0, up, 0], [0, -up, 0], [aside, up, 0], [-aside, up, 0], [aside, -up, 0], [-aside, -up, 0]];
    const beside = (share: number): readonly { middle: Vec3; reach: number }[] => sides.map(([x, y]) => ballAt([x + Math.sign(x) * share, y + Math.sign(y) * share, -AWAY]));
    assert.equal(rowsSeen(aspect, beside(0.9)).length, sides.length, `reaching in, ${aspect}`);
    assert.deepEqual(rowsSeen(aspect, beside(4)), [], `wholly outside, ${aspect}`);
  }
});

test('what stands behind the camera is not drawn, and what surrounds it is', () => {
  assert.deepEqual(rowsSeen(1.78, [ballAt([0, 0, 20]), ballAt([0, 0, 3], 8), ballAt([0, 0, -20])]), [1, 2]);
});

test('neighbours that show go out in one order, and an unseen one between them splits it', () => {
  const ahead = ballAt([0, 0, -20]);
  const behind = ballAt([0, 0, 20]);
  assert.equal(seenRuns(picture(1), [ahead, ahead, ahead]).length, 1);
  assert.equal(seenRuns(picture(1), [ahead, behind, ahead]).length, 2);
  assert.deepEqual(seenRuns(picture(1), []), []);
});

test('the ball round a limb holds both its ends, and a posed one follows its bone', () => {
  assert.deepEqual(ballRound([0, 0, 0], [0, 4, 0], 1), { middle: [0, 2, 0], reach: 3 });
  const moved = posedBall([0, 0, 0, 1, 2.5, 0, 0, 0], { middle: [0, 1, 0], reach: 1 });
  assert.deepEqual(moved.middle.map((part) => Math.round(part * 1000) / 1000), [5, 1, 0]);
  assert.ok(moved.reach > 1);
});

test('rows are read at their own places', () => {
  assert.deepEqual(ballsOfRows([1, 2, 3, 4, 5, 6, 7, 8], 4, 2, (at) => ballAt([at(0), at(1), at(2)], at(3))), [ballAt([1, 2, 3], 4), ballAt([5, 6, 7], 8)]);
});
