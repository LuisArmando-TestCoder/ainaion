import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostFactor } from '../scripts/host-speed.mjs';
import { fly, newFlock, openAir, STEP } from './support/nightwing-air.ts';

const BUDGET = { frightenedMilliseconds: 0.25, driftingMilliseconds: 0.16 } as const;
const ROUNDS = { count: 6, seconds: 2 } as const;

function quietestStep(run: (seconds: number) => void): number {
  return Math.min(...Array.from({ length: ROUNDS.count }, () => {
    const started = process.hrtime.bigint();
    run(ROUNDS.seconds);
    return Number(process.hrtime.bigint() - started) / 1e6 / (ROUNDS.seconds / STEP);
  }));
}

test('eight flocks in the air at once cost about a millisecond, and a frightened one hardly more', () => {
  const flock = newFlock();
  const air = openAir();
  const drifting = quietestStep((seconds) => fly(flock, air, seconds));
  const frightened = quietestStep((seconds) => fly(flock, { ...air, scares: [flock.placeOf(0)] }, seconds));
  const slower = hostFactor();
  assert.ok(drifting < BUDGET.driftingMilliseconds * slower, `drifting ${drifting.toFixed(3)} ms a step`);
  assert.ok(frightened < BUDGET.frightenedMilliseconds * slower, `frightened ${frightened.toFixed(3)} ms a step`);
});
