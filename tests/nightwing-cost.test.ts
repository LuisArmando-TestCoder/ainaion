import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostFactor } from '../scripts/host-speed.mjs';
import { EMPTY_AIR, fly, newFlock, STEP, visitor } from './support/nightwing-air.ts';

const BUDGET = { flyingMilliseconds: 1, restingMilliseconds: 0.03 } as const;
const ROUNDS = { count: 6, seconds: 2 } as const;

function quietestStep(run: (seconds: number) => void): number {
  return Math.min(...Array.from({ length: ROUNDS.count }, () => {
    const started = process.hrtime.bigint();
    run(ROUNDS.seconds);
    return Number(process.hrtime.bigint() - started) / 1e6 / (ROUNDS.seconds / STEP);
  }));
}

test('a sleeping flock costs next to nothing and a flying one stays inside its budget', () => {
  const flock = newFlock();
  const watched = { ...EMPTY_AIR, scares: [visitor] };
  const resting = quietestStep((seconds) => fly(flock, EMPTY_AIR, seconds));
  fly(flock, watched, 3);
  const roaming = quietestStep((seconds) => fly(flock, watched, seconds));
  const slower = hostFactor();
  assert.ok(resting < BUDGET.restingMilliseconds * slower, `resting ${resting.toFixed(3)} ms a step`);
  assert.ok(roaming < BUDGET.flyingMilliseconds * slower, `roaming ${roaming.toFixed(3)} ms a step`);
});
