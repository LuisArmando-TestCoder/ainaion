/** @central Holds patient work to steps so short that no picture waits for one. The work is done a few times over, and each step counts at its quickest, so a busy machine fails nothing. */
import assert from 'node:assert/strict';
import { elapsedMilliseconds } from '../../src/engine/clock/index.ts';
import type { Patient } from '../../src/engine/math/index.ts';
import { hostFactor } from '../../scripts/host-speed.mjs';

const ROUNDS = 3;
const LONGEST_STEP_MILLISECONDS = 12;

function stepsOf(work: Patient<unknown>): readonly number[] {
  const spent: number[] = [];
  for (let isDone = false; !isDone; ) spent.push(elapsedMilliseconds(() => (isDone = work.next().done === true)));
  return spent;
}

export function assertShortSteps(name: string, workAnew: () => Patient<unknown>, wholeMilliseconds: number): void {
  const rounds = Array.from({ length: ROUNDS }, () => stepsOf(workAnew()));
  const steps = rounds[0]!.map((_, step) => Math.min(...rounds.map((round) => round[step]!)));
  const [longest, whole] = [Math.max(...steps), steps.reduce((sum, step) => sum + step, 0)];
  const allowed = hostFactor();
  assert.ok(longest < LONGEST_STEP_MILLISECONDS * allowed, `${name}: step ${steps.indexOf(longest)} of ${steps.length} took ${longest.toFixed(1)} ms`);
  assert.ok(whole < wholeMilliseconds * allowed, `${name}: the whole took ${whole.toFixed(0)} ms`);
}
