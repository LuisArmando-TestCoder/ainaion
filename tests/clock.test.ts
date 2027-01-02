import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceClock, startFixedStepLoop, STEP_SECONDS, MAX_STEPS_PER_FRAME, STEPS_BUDGET, stepsAfforded } from '../src/engine/clock/fixed-step.ts';

function simulate(frameSeconds: number, totalSeconds: number, timeScale = 1): number {
  let pending = 0;
  let steps = 0;
  for (let t = 0; t < totalSeconds - 1e-9; t += frameSeconds) {
    const advance = advanceClock(pending, frameSeconds, timeScale);
    pending = advance.pending;
    steps += advance.steps;
    assert.ok(advance.blend >= 0 && advance.blend < 1);
  }
  return steps;
}

test('the simulation takes the same steps at 15, 30, 60 and 144 frames per second', () => {
  const expected = Math.round(2 / STEP_SECONDS);
  for (const fps of [15, 30, 60, 144]) assert.ok(Math.abs(simulate(1 / fps, 2) - expected) <= 1, `${fps} fps`);
});

test('below 15 frames per second the world slows down instead of piling up steps', () => {
  assert.equal(simulate(1 / 5, 2), 10 * MAX_STEPS_PER_FRAME);
});

test('a paused clock never steps', () => {
  assert.equal(simulate(1 / 60, 3, 0), 0);
});

test('a long hitch is clamped instead of spiralling', () => {
  assert.ok(advanceClock(0, 5).steps <= MAX_STEPS_PER_FRAME);
});

test('an error in a step stops the world out loud, not in silence', () => {
  const frames: FrameRequestCallback[] = [];
  const before = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (callback) => frames.push(callback);
  const told: unknown[] = [];
  const broken = new Error('no samples');
  startFixedStepLoop({ step: () => { throw broken; }, draw: () => undefined, stopped: (error) => told.push(error) });
  frames.shift()!(1e12);
  globalThis.requestAnimationFrame = before;
  assert.deepEqual([told, frames.length], [[broken], 0]);
});

test('slow steps are run fewer to a picture, so that one dear moment slows the world and does not stop the pictures', () => {
  assert.equal(stepsAfforded(0), MAX_STEPS_PER_FRAME);
  assert.equal(stepsAfforded(0.009), MAX_STEPS_PER_FRAME);
  assert.equal(stepsAfforded(0.064), 1);
  for (let seconds = 0.001; seconds < 0.2; seconds += 0.001) assert.ok(stepsAfforded(seconds) === 1 || stepsAfforded(seconds) * seconds <= STEPS_BUDGET.seconds);
  assert.equal(advanceClock(0, 1, 1, 1).steps, 1);
  assert.ok(advanceClock(0, 1, 1, 1).pending < STEP_SECONDS);
});
