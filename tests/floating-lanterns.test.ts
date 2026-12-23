/** @central Lanterns stand lit on their own post all night, float dark in the air all day, and pass between the two without a jump. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIREFLIES } from '../src/engine/world/fireflies.ts';
import { FLOATING_LANTERNS, floatingLanternPose } from '../src/engine/world/floating-lanterns.ts';
import { SOLIDS } from '../src/engine/world/solid-set.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';

const UP = [0.8, 0.36, -0.48] as const;
const OWNS = [0, 0.13, 0.37, 0.52, 0.71, 0.99];
const STEP = 1 / 60;

const elevationAt = (seconds: number): number => sunDirection(seconds).reduce((sum, value, axis) => sum + value * UP[axis]!, 0);
const poseAt = (seconds: number, own: number) => floatingLanternPose(elevationAt(seconds), seconds, own);

test('lanterns stand lit on their own post by night and hang dark in the air by day', () => {
  for (const own of OWNS) {
    for (let seconds = 0; seconds < DAY_SECONDS; seconds += 3) {
      const { lift, lit, offset, sway, turn } = poseAt(seconds, own);
      if (elevationAt(seconds) < FLOATING_LANTERNS.earliestSun) {
        assert.equal(lit, 1);
        assert.ok([lift, turn, ...offset, ...sway].every((value) => Math.abs(value) === 0));
      }
      if (elevationAt(seconds) > FLOATING_LANTERNS.earliestSun + FLOATING_LANTERNS.staggerSun + FLOATING_LANTERNS.liftSun) {
        assert.equal(lift, 1);
        assert.equal(lit, 0);
        assert.ok(offset[1] > 0.9, 'it hangs clear of its post');
      }
      assert.ok(offset[1] >= 0, 'it never sinks into the ground');
    }
  }
});

test('through a whole day a lantern drifts gently and never jumps', () => {
  for (const own of OWNS) {
    let last = poseAt(0, own);
    for (let step = 1; step <= DAY_SECONDS / STEP; step++) {
      const pose = poseAt(step * STEP, own);
      const moved = Math.sqrt(pose.offset.reduce((sum, value, axis) => sum + (value - last.offset[axis]!) ** 2, 0));
      assert.ok(moved < 1 * STEP, `moved ${moved} m in a step at ${step * STEP} s`);
      assert.ok(Math.abs(pose.turn - last.turn) < 0.3 * STEP);
      last = pose;
    }
  }
});

test('fireflies and lamps are the same yellow', () => {
  for (const channel of [1, 2] as const) {
    assert.ok(Math.abs(FIREFLIES.glow[channel] / FIREFLIES.glow[0] - SOLIDS.glow[channel] / SOLIDS.glow[0]) < 1e-9);
  }
  assert.ok(FIREFLIES.glow[1] > FIREFLIES.glow[0] * 0.55, 'yellow, not orange');
});
