/** @central A minute of life is kept as moments, so each of them has to be small and still lead back to the very same place. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { createGiantPair } from '../src/engine/life/giant/pair.ts';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { planRoute } from '../src/engine/life/giant/route.ts';
import type { Restore, Vec3 } from '../src/engine/math/index.ts';
import { createMedusaShoal, MEDUSA_FLOCKS, PLANET } from '../src/engine/world/index.ts';
import { newFlock, OPEN_AIR, places, STEP } from './support/nightwing-air.ts';

const MOMENTS = 200;
const STEPS_EACH = 3;
const MOST_ASTRAY = 1e-3;
const MOST_ASTRAY_ONWARD = 0.15;
const CALM: Vec3 = [0, 0, 0];
const HOME: Vec3 = [0, PLANET.radius, 0];

setFlagsFromString('--expose-gc');
const collect = runInNewContext('gc') as () => void;
const bytesInUse = (): number => {
  collect();
  const { heapUsed, arrayBuffers } = process.memoryUsage();
  return heapUsed + arrayBuffers;
};

interface Being {
  readonly step: () => void;
  readonly keep: () => Restore;
  readonly shown: () => readonly number[];
  readonly mostBytes: number;
}

function giants(): Being {
  const asset = parseGiant(readFileSync('assets/giant.bin'));
  const terrain = { under: () => ({ radius: PLANET.radius }), waterRadius: PLANET.radius - 1 };
  const pair = createGiantPair(asset, terrain, planRoute(terrain, [], PLANET.radius, 1));
  const eyes = pair.giants.map((giant) => giant.middle());
  return { step: () => pair.step(STEP, () => CALM, eyes), keep: pair.keep, shown: () => pair.giants.flatMap((giant) => giant.placed()!.places.flat()), mostBytes: 30000 };
}

function nightwings(): Being {
  const flock = newFlock();
  return { step: () => flock.step(OPEN_AIR, STEP), keep: flock.keep, shown: () => places(flock).flat(), mostBytes: flock.count * 48 + 2000 };
}

function medusas(): Being {
  let seconds = 0;
  const shoal = createMedusaShoal(MEDUSA_FLOCKS, { skyline: () => PLANET.radius, closed: [] }, HOME, seconds);
  return {
    step: () => shoal.step(HOME, (seconds += STEP)),
    keep: () => {
      const [kept, restore] = [seconds, shoal.keep()];
      return () => {
        seconds = kept;
        restore();
      };
    },
    shown: () => shoal.poses(1).flatMap(({ at }) => at),
    mostBytes: 6000,
  };
}

Object.entries({ giants, nightwings, medusas }).forEach(([name, create]) =>
  test(`the ${name} go back to where they were, and a moment of them is small`, () => {
    const { step, keep, shown, mostBytes } = create();
    const after = (steps: number): void => Array.from({ length: steps }).forEach(step);
    const moments: Restore[] = [];
    after(STEPS_EACH);
    const start = shown();
    const restart = keep();
    after(STEPS_EACH);
    const onward = shown();
    const before = bytesInUse();
    for (let moment = 0; moment < MOMENTS; moment++) {
      moments.push(keep());
      after(STEPS_EACH);
    }
    const bytesEach = (bytesInUse() - before) / MOMENTS;
    assert.ok(bytesEach < mostBytes, `a moment takes ${bytesEach.toFixed(0)} bytes`);
    const end = shown();
    [restart, ...moments].reverse().forEach((restore) => restore());
    const astray = (one: readonly number[], other: readonly number[]): number => Math.max(...one.map((value, index) => Math.abs(value - other[index]!)));
    assert.ok(astray(start, end) > 0.1, 'nothing moved');
    assert.ok(astray(start, shown()) < MOST_ASTRAY, `came back ${astray(start, shown())} m astray`);
    after(STEPS_EACH);
    assert.ok(astray(onward, shown()) < MOST_ASTRAY_ONWARD, `went on ${astray(onward, shown())} m beside the way it took before`);
  }));
