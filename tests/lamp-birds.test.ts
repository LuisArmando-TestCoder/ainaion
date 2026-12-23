/** @central A lamp post is a lamp all night and a bird all day, and moves between the two without a jump, ending every night as the post it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIREFLIES } from '../src/engine/world/fireflies.ts';
import { GARDEN_FURNITURE, GARDEN_OBJECTS } from '../src/engine/world/garden-objects.ts';
import { LAMP_BIRD_PARTS, lampBirdPose } from '../src/engine/world/lamp-birds.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';

const UP = [0.8, 0.36, -0.48] as const;
const TURN = 0.7;
const OWNS = [0, 0.13, 0.37, 0.52, 0.71, 0.99];
const STEP = 1 / 60;

const elevationAt = (seconds: number): number => sunDirection(seconds).reduce((sum, value, axis) => sum + value * UP[axis]!, 0);
const poseAt = (seconds: number, own: number) => lampBirdPose(sunDirection(seconds), UP, TURN, own);

test('lamps by night at their own post, birds in the air by day', () => {
  for (const own of OWNS) {
    for (let seconds = 0; seconds < DAY_SECONDS; seconds += 3) {
      const pose = poseAt(seconds, own);
      if (elevationAt(seconds) < -0.06) {
        assert.equal(pose.fold, 0);
        assert.equal(pose.yaw, TURN);
        assert.ok(pose.offset.every((value) => Math.abs(value) === 0));
      }
      if (elevationAt(seconds) > 0.24) {
        assert.equal(pose.fold, 1);
        assert.ok(pose.offset[1] > 1.3, 'it flies above its post');
      }
      assert.ok(pose.flight === 0 || pose.fold === 1, 'it is a whole bird before it leaves');
    }
  }
});

test('through a whole day the bird never jumps or snaps round, noon and midnight included', () => {
  const wrapped = (angle: number): number => Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  for (const own of OWNS) {
    let last = poseAt(0, own);
    for (let step = 1; step <= DAY_SECONDS / STEP; step++) {
      const pose = poseAt(step * STEP, own);
      const moved = Math.sqrt(pose.offset.reduce((sum, value, axis) => sum + (value - last.offset[axis]!) ** 2, 0));
      assert.ok(moved < 5 * STEP, `moved ${moved} m in a step at ${step * STEP} s`);
      assert.ok(wrapped(pose.yaw - last.yaw) < 3 * STEP, `turned ${wrapped(pose.yaw - last.yaw)} in a step at ${step * STEP} s`);
      last = pose;
    }
  }
});

test('a circling bird flies the way it faces', () => {
  for (const own of OWNS) {
    for (let seconds = 0; seconds < DAY_SECONDS; seconds += 7) {
      const from = poseAt(seconds, own);
      const to = poseAt(seconds + 0.05, own);
      if (from.flight < 1 || to.flight < 1) continue;
      const east = to.offset[0] - from.offset[0];
      const north = to.offset[2] - from.offset[2];
      const along = (east * Math.cos(from.yaw) + north * Math.sin(from.yaw)) / Math.sqrt(east * east + north * north);
      assert.ok(along > 0.95, `flies ${along} along its heading at ${seconds} s`);
    }
  }
});

test('every box of the lamp has a place in the bird, and the wings mirror each other', () => {
  assert.equal(GARDEN_FURNITURE['lamp post'].length, LAMP_BIRD_PARTS.length);
  const [left, right] = LAMP_BIRD_PARTS.filter((part) => part.flaps !== 0);
  assert.deepEqual(left!.half, right!.half);
  assert.equal(left!.middle[2], -right!.middle[2]);
  assert.equal(left!.flaps, -right!.flaps);
});

test('fireflies and lamps are the same yellow', () => {
  for (const channel of [1, 2] as const) {
    assert.ok(Math.abs(FIREFLIES.glow[channel] / FIREFLIES.glow[0] - GARDEN_OBJECTS.glow[channel] / GARDEN_OBJECTS.glow[0]) < 1e-9);
  }
  assert.ok(FIREFLIES.glow[1] > FIREFLIES.glow[0] * 0.55, 'yellow, not orange');
});
