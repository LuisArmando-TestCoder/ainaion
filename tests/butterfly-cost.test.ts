import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostFactor } from '../scripts/host-speed.mjs';
import { creatureBeside, EMPTY_AIR, fly, newFlock, STEP, visitor } from './support/butterfly-air.ts';

const BUDGET = { flyingMilliseconds: 1, restingMilliseconds: 0.03 } as const;

function meanStep(run: () => void, seconds: number): number {
  const started = process.hrtime.bigint();
  run();
  return Number(process.hrtime.bigint() - started) / 1e6 / (seconds / STEP);
}

test('a sleeping flock costs next to nothing and a flying one stays inside its budget', () => {
  const flock = newFlock();
  const watched = { ...EMPTY_AIR, scares: [visitor] };
  const resting = meanStep(() => fly(flock, EMPTY_AIR, 10), 10);
  fly(flock, watched, 3);
  const roaming = meanStep(() => fly(flock, watched, 10), 10);
  const circling = meanStep(() => fly(flock, { ...watched, hosts: [creatureBeside(90)] }, 10), 10);
  const slower = hostFactor();
  assert.ok(resting < BUDGET.restingMilliseconds * slower, `resting ${resting.toFixed(3)} ms a step`);
  assert.ok(roaming < BUDGET.flyingMilliseconds * slower, `roaming ${roaming.toFixed(3)} ms a step`);
  assert.ok(circling < BUDGET.flyingMilliseconds * slower, `circling ${circling.toFixed(3)} ms a step`);
});
