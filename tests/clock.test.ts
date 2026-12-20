import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceClock, STEP_SECONDS } from '../src/engine/clock/fixed-step.ts';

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

test('the simulation takes the same steps at 5, 30, 60 and 144 frames per second', () => {
  const expected = Math.round(2 / STEP_SECONDS);
  for (const fps of [30, 60, 144]) assert.ok(Math.abs(simulate(1 / fps, 2) - expected) <= 1, `${fps} fps`);
  assert.ok(Math.abs(simulate(1 / 5, 2) - expected) <= 1, '5 fps');
});

test('a paused clock never steps', () => {
  assert.equal(simulate(1 / 60, 3, 0), 0);
});

test('a long hitch is clamped instead of spiralling', () => {
  assert.ok(advanceClock(0, 5).steps <= 15);
});
