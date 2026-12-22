import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipArmDirection } from '../src/engine/anim/clip-arms.ts';
import { GAIT_CLIPS, GAIT_CLIP_SAMPLES } from '../src/engine/anim/gait-clips.ts';
import { clipSwingAt } from '../src/engine/anim/clip-legs.ts';
import { footOffset, STANCE_FRACTION, targetPose } from '../src/engine/anim/gait.ts';
import { REST_POSE } from '../src/engine/body/anatomy.ts';
import { dot, length, normalize, sub } from '../src/engine/math/vec3.ts';
import { PACES } from '../src/engine/physics/walker.ts';

const UNIT = 1e-3;
const BONE_DRIFT = 1e-6;
const FOLLOWS = 0.9;
const PHASES = Array.from({ length: 16 }, (_, index) => index / 16);

test('each clip holds one whole cycle of unit directions for both arms', () => {
  Object.values(GAIT_CLIPS).forEach((clip) =>
    Object.values(clip).forEach((bone) =>
      [bone.L, bone.R].forEach((cycle) => {
        assert.equal(cycle.length, GAIT_CLIP_SAMPLES);
        (cycle as readonly (readonly number[])[]).forEach((direction) => assert.ok(Math.abs(Math.hypot(...direction) - 1) < UNIT));
      }),
    ),
  );
});

test('as the left foot lands ahead, the clip has the right arm forward and the left arm back', () => {
  assert.ok(clipArmDirection('upperArm', 'R', 0, 0)[2] > 0);
  assert.ok(clipArmDirection('upperArm', 'L', 0, 0)[2] < 0);
});

test('at a walk the upper arms point where the walk clip points them, and keep their length', () => {
  PHASES.forEach((phase) => {
    const pose = targetPose(phase, PACES.walk);
    (['L', 'R'] as const).forEach((side) => {
      const upperArm = sub(pose[`elbow${side}`], pose[`shoulder${side}`]);
      const alike = dot(normalize(upperArm), clipArmDirection('upperArm', side, phase, 0));
      assert.ok(alike > FOLLOWS, `the ${side} upper arm is ${alike.toFixed(2)} alike the clip at phase ${phase}`);
      assert.ok(Math.abs(length(upperArm) - length(sub(REST_POSE[`elbow${side}`], REST_POSE[`shoulder${side}`]))) < BONE_DRIFT);
    });
  });
});

test('the swinging foot leaves the ground where the planted foot left off and lands where the next step starts', () => {
  const stride = 0.7;
  const clip = { running: 0, share: 1 };
  const leaving = footOffset(STANCE_FRACTION, stride, 0.5, clip);
  const landing = footOffset(1 - 1e-9, stride, 0.5, clip);
  assert.ok(Math.abs(leaving.forward - footOffset(STANCE_FRACTION - 1e-9, stride, 0.5, clip).forward) < 1e-6);
  assert.ok(Math.abs(landing.forward - footOffset(0, stride, 0.5, clip).forward) < 1e-6);
  assert.ok(leaving.lift < 1e-6 && landing.lift < 1e-6);
});

test('through the swing the foot rises off the ground and only moves forward, as in the clips', () => {
  [0, 1].forEach((running) => {
    const path = Array.from({ length: 33 }, (_, index) => clipSwingAt(index / 32, running));
    assert.ok(Math.max(...path.map((point) => point.lift)) > 0.05);
    path.slice(1).forEach((point, index) => assert.ok(point.along >= path[index]!.along));
  });
});
