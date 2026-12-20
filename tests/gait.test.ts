import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footOffset, MAX_FOOT_DROP, phaseRate, pose, SHIN_LENGTH, STANCE_FRACTION, strideLength, THIGH_LENGTH } from '../src/engine/anim/gait.ts';

test('a planted foot stays still in the world while the body walks over it', () => {
  const speed = 1.25;
  const stride = strideLength(speed);
  const step = 1 / 600;
  let phase = 0.01;
  let bodyZ = 0;
  const plantedAt = bodyZ + footOffset(phase, stride).forward;
  while (phase < STANCE_FRACTION - 0.01) {
    phase += phaseRate(speed) * step;
    bodyZ += speed * step;
    const footWorld = bodyZ + footOffset(phase, stride).forward;
    assert.ok(Math.abs(footWorld - plantedAt) < 1e-3, `foot slid ${footWorld - plantedAt} m`);
  }
});

test('the swinging foot lifts off the sand and lands again', () => {
  const stride = strideLength(1);
  assert.equal(footOffset(0.3, stride).lift, 0);
  assert.ok(footOffset(0.8, stride).lift > 0.05);
  assert.ok(footOffset(0.999, stride).lift < 0.01);
});

test('each foot follows the ground under it while the leg keeps its length', () => {
  const step = 0.3;
  const raised = pose(0.2, 1, (side) => (side > 0 ? step : 0));
  const flat = pose(0.2, 1);
  const length = (segment: { from: readonly number[]; to: readonly number[] }): number => Math.hypot(...segment.to.map((value, i) => value - segment.from[i]!));
  const rightAnkle = (segments: typeof flat) => segments[4]!.to;
  assert.ok(Math.abs(rightAnkle(raised)[1]! - rightAnkle(flat)[1]! - step) < 1e-9);
  for (const index of [0, 1, 3, 4]) {
    assert.ok(Math.abs(length(raised[index]!) - [THIGH_LENGTH, SHIN_LENGTH][index % 3]!) < 1e-6, `segment ${index} stretched`);
  }
});

test('a foot over a hole lowers the hips instead of stretching the leg', () => {
  const drop = -0.3;
  const sunk = pose(0.2, 1, () => drop);
  const flat = pose(0.2, 1);
  assert.ok(Math.abs(sunk[0]!.from[1]! - flat[0]!.from[1]! - drop) < 1e-9);
  assert.ok(pose(0.2, 1, () => -5)[1]!.to[1]! >= -MAX_FOOT_DROP);
});
