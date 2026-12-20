import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BONES, descendants, REST_POSE, STATURE } from '../src/engine/body/anatomy.ts';
import { enforceLimits, JOINT_LIMITS, limitExcess, worstExcess, type MutablePose } from '../src/engine/body/joint-limits.ts';
import { capsulesOf } from '../src/engine/body/shapes.ts';
import { add, length, rotateAround, sub } from '../src/engine/math/vec3.ts';

const boneLengths = (pose: MutablePose | typeof REST_POSE): number[] => BONES.map(([a, b]) => length(sub(pose[b], pose[a])));

test('the rest pose is a standing human of the stated height, inside every limit', () => {
  const top = Math.max(...capsulesOf(REST_POSE).map((capsule) => Math.max(capsule.from[1] + capsule.radiusFrom, capsule.to[1] + capsule.radiusTo)));
  assert.ok(Math.abs(top - STATURE) < 0.04, `figure is ${top.toFixed(3)} m tall`);
  assert.ok(worstExcess(REST_POSE).degrees === 0);
});

test('left and right sides mirror each other', () => {
  for (const [a, b] of BONES) {
    if (!a.endsWith('L') || !b.endsWith('L')) continue;
    const mirror = (joint: string) => joint.replace(/L$/, 'R') as typeof a;
    assert.ok(Math.abs(length(sub(REST_POSE[b], REST_POSE[a])) - length(sub(REST_POSE[mirror(b)], REST_POSE[mirror(a)]))) < 1e-12);
  }
});

test('a subtree is the joint and everything hanging from it', () => {
  assert.deepEqual(descendants('hipL'), ['hipL', 'kneeL', 'ankleL', 'toeL']);
});

test('a knee bent backwards is folded back inside its range without stretching any bone', () => {
  const pose = { ...REST_POSE } as MutablePose;
  const knee = pose.kneeL;
  for (const joint of ['ankleL', 'toeL'] as const) pose[joint] = add(knee, rotateAround(sub(pose[joint], knee), [1, 0, 0], -0.7));
  const knees = JOINT_LIMITS.filter((limit) => limit.pivot === 'kneeL');
  assert.ok(knees.some((limit) => limitExcess(pose, limit) > 20));
  const lengths = boneLengths(pose);
  enforceLimits(pose);
  assert.ok(worstExcess(pose).degrees < 1e-6);
  boneLengths(pose).forEach((value, index) => assert.ok(Math.abs(value - lengths[index]!) < 1e-9));
});

test('a head twisted past the neck range comes back to its limit', () => {
  const pose = { ...REST_POSE } as MutablePose;
  pose.head = add(pose.neck, rotateAround(sub(pose.head, pose.neck), [1, 0, 0], 1.6));
  assert.ok(worstExcess(pose).degrees > 30);
  enforceLimits(pose);
  assert.ok(worstExcess(pose).degrees < 1e-6);
});
