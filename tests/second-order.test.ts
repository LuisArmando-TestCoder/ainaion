import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../src/engine/anim/second-order.ts';

const run = (motion: Motion, seconds: number, step: number, observe: (state: SecondOrder) => void = () => {}): SecondOrder => {
  let state = settleAt([0, 0, 0]);
  for (let t = 0; t < seconds - 1e-9; t += step) {
    state = stepSecondOrder(state, motion, [1, 0, 0], step);
    observe(state);
  }
  return state;
};

test('the output settles on a still input', () => {
  const end = run({ frequency: 2, damping: 0.5, response: 1 }, 6, 1 / 60);
  assert.ok(Math.abs(end.value[0] - 1) < 1e-3);
});

test('an underdamped step overshoots by the textbook amount', () => {
  const damping = 0.5;
  let peak = 0;
  run({ frequency: 1.5, damping, response: 0 }, 4, 1 / 1000, (state) => (peak = Math.max(peak, state.value[0])));
  const expected = Math.exp((-Math.PI * damping) / Math.sqrt(1 - damping * damping));
  assert.ok(Math.abs(peak - 1 - expected) < 0.01, `overshoot ${(peak - 1).toFixed(3)} vs ${expected.toFixed(3)}`);
});

test('a negative response anticipates by moving away first', () => {
  let lowest = 0;
  run({ frequency: 2, damping: 1, response: -2 }, 1, 1 / 240, (state) => (lowest = Math.min(lowest, state.value[0])));
  assert.ok(lowest < -0.05);
});

test('a one-second frame spike on a stiff filter stays bounded', () => {
  let largest = 0;
  run({ frequency: 12, damping: 0.2, response: 2 }, 20, 1, (state) => (largest = Math.max(largest, Math.abs(state.value[0]))));
  assert.ok(Number.isFinite(largest) && largest < 3, `peaked at ${largest}`);
});

test('the motion looks the same at 30 and 144 frames per second', () => {
  const motion = { frequency: 1.2, damping: 0.6, response: 1 };
  const sample = (step: number): number => run(motion, 0.5, step).value[0];
  assert.ok(Math.abs(sample(1 / 30) - sample(1 / 144)) < 0.04);
});
