import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostFactor } from '../scripts/host-speed.mjs';
import { createNightwingFlock, NIGHTWING_FLIGHT, NIGHTWING_SIGHT } from '../src/engine/life/index.ts';
import { length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createRocks, NIGHTWINGS, WORLD_SEED } from '../src/engine/world/index.ts';
import { fly, groundRadius, JOURNEY, newFlock, OPEN_AIR, STEP } from './support/nightwing-air.ts';

const BUDGET = { frightenedMilliseconds: 0.25, calmMilliseconds: 0.16 } as const;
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
  const calm = quietestStep((seconds) => fly(flock, OPEN_AIR, seconds));
  const frightened = quietestStep((seconds) => fly(flock, { ...OPEN_AIR, scares: [flock.placeOf(0)] }, seconds));
  const slower = hostFactor();
  assert.ok(calm < BUDGET.calmMilliseconds * slower, `calm ${calm.toFixed(3)} ms a step`);
  assert.ok(frightened < BUDGET.frightenedMilliseconds * slower, `frightened ${frightened.toFixed(3)} ms a step`);
});

test('a flock shut in on every side asks only so much in any one step, and climbs', () => {
  const flock = newFlock();
  let asked = 0;
  let most = 0;
  const lid = length(flock.middle());
  const shutIn = { ...OPEN_AIR, holds: () => (asked++, true) };
  fly(flock, shutIn, 2, () => {
    most = Math.max(most, asked);
    asked = 0;
  });
  const turning = Math.ceil(flock.count / NIGHTWING_FLIGHT.turnsEverySteps);
  assert.ok(most > 0 && most <= turning * (NIGHTWING_SIGHT.raysATurn + 1) * NIGHTWING_SIGHT.looks, `${most} questions in one step`);
  assert.ok(length(flock.middle()) > lid, 'nobody climbed out');
});

test('a flock at a mesa keeps out of the stone without laying a single column of it', () => {
  const rocks = createRocks(buildPlanet(WORLD_SEED), () => true);
  const mesa = rocks.all.find(({ kind, reach }) => kind === 'mesa' && reach > 18)!;
  const beside = normalize(scale(mesa.up, 1));
  const round = { ...JOURNEY, at: (): Vec3 => beside };
  const flock = createNightwingFlock({ count: NIGHTWINGS.each, seed: 7, journey: round, metres: 0, groundRadius: (up) => Math.max(groundRadius(up), rocks.topAt(up)) });
  fly(flock, { ...OPEN_AIR, holds: rocks.mayHold }, 20);
  const isLaid = rocks.skins.some(({ levels }) => levels.some((level) => Array.from({ length: level.around }, (_, side) => level.isLaid(side)).some(Boolean)));
  assert.ok(!isLaid, 'the flock had the stone laid');
  const inside = Array.from({ length: flock.count }, (_, index) => flock.placeOf(index)).filter(rocks.holds).length;
  assert.ok(inside < flock.count / 20, `${inside} fly inside the stone`);
});
