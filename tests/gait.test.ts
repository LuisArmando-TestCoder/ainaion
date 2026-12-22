import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footOffset, phaseRate, STANCE_FRACTION, strideLength, targetPose } from '../src/engine/anim/gait.ts';
import { LIMB } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { length, sub } from '../src/engine/math/vec3.ts';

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

const RAISED_STEP_SLACK = 0.04;

test('a raised step lifts only the foot above it, and the leg keeps its bone lengths', () => {
  const rise = 0.3;
  const raised = targetPose(0.2, 1, (side) => (side > 0 ? rise : 0));
  const flat = targetPose(0.2, 1);
  assert.ok(Math.abs(raised.ankleR[1] - flat.ankleR[1] - rise) < RAISED_STEP_SLACK, `ankle rose ${raised.ankleR[1] - flat.ankleR[1]}`);
  assert.ok(Math.abs(raised.ankleL[1] - flat.ankleL[1]) < 0.02);
  for (const pose of [raised, flat]) {
    assert.ok(Math.abs(length(sub(pose.kneeR, pose.hipR)) - LIMB.thigh) < 1e-6);
    assert.ok(Math.abs(length(sub(pose.ankleR, pose.kneeR)) - LIMB.shin) < 1e-6);
  }
});

test('ground that falls away lowers the hips instead of stretching the legs', () => {
  const sunk = targetPose(0.2, 1, () => -0.3);
  const flat = targetPose(0.2, 1);
  assert.ok(flat.hipL[1] - sunk.hipL[1] > 0.2);
  for (const side of ['L', 'R'] as const) {
    assert.ok(length(sub(sunk[`ankle${side}`], sunk[`hip${side}`])) <= LIMB.thigh + LIMB.shin + 1e-9);
  }
});

test('every target pose on every slope, phase and speed respects every joint limit', () => {
  for (const slope of [-0.8, -0.4, 0, 0.4, 0.8]) {
    for (let phase = 0; phase < 1; phase += 0.025) {
      for (const speed of [0, 0.5, 1.25]) {
        const worst = worstExcess(targetPose(phase, speed, (_side, forward) => slope * forward));
        assert.ok(worst.degrees < 0.01, `${worst.limit.pivot} over by ${worst.degrees.toFixed(2)} degrees at slope ${slope}, phase ${phase}`);
      }
    }
  }
});

test('the body leans into a climb and back on a descent', () => {
  const lean = (slope: number): number => {
    const pose = targetPose(0.3, 1, (_side, forward) => slope * forward);
    return pose.chest[2] - pose.pelvis[2];
  };
  assert.ok(lean(0.5) > lean(0) + 0.05);
  assert.ok(lean(-0.5) < lean(0) - 0.05);
});
