import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footOffset, phaseRate, STANCE_FRACTION, strideLength } from '../src/engine/anim/gait.ts';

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
