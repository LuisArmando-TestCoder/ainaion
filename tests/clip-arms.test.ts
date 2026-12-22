import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipArmDirection } from '../src/engine/anim/clip-arms.ts';
import { GAIT_CLIPS, GAIT_CLIP_SAMPLES } from '../src/engine/anim/gait-clips.ts';
import { targetPose } from '../src/engine/anim/gait.ts';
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
