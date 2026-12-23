import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WIND, windSpeedAt, windStrength } from '../src/engine/world/wind-params.ts';

const SEED = 7;
const STEP = 0.5;
const strengths = Array.from({ length: (40 * 60) / STEP }, (_, index) => windStrength(index * STEP, SEED));
const share = (holds: (strength: number) => boolean): number => strengths.filter(holds).length / strengths.length;
const STRONG = 0.5;
const LOW = 0.2;

test('low wind is the usual state and strong wind is the rare one', () => {
  assert.ok(share((strength) => strength < LOW) > 0.55, `low wind only ${(share((strength) => strength < LOW) * 100).toFixed(0)}% of the time`);
  assert.ok(share((strength) => strength > STRONG) < 0.15, `strong wind ${(share((strength) => strength > STRONG) * 100).toFixed(0)}% of the time`);
  assert.ok(share((strength) => strength > STRONG) > 0.02, 'strong wind never came');
});

test('the less common a strength, the stronger it is: time spent falls as strength rises', () => {
  const bands = [0, 0.2, 0.4, 0.6, 0.8].map((from) => share((strength) => strength >= from && strength < from + 0.2));
  bands.slice(1).forEach((band, index) => assert.ok(band <= bands[index]!, `band ${index + 1} holds ${band} against ${bands[index]}`));
});

test('strong wind comes as separate spurts with calm between, not one long blow', () => {
  const spurts = strengths.filter((strength, index) => strength > STRONG && strengths[index - 1]! <= STRONG).length;
  assert.ok(spurts >= 8, `${spurts} spurts in 40 minutes`);
  const longest = strengths.reduce((run, strength) => (strength > STRONG ? { now: run.now + STEP, most: Math.max(run.most, run.now + STEP) } : { now: 0, most: run.most }), { now: 0, most: 0 }).most;
  assert.ok(longest < 30, `one spurt lasted ${longest} seconds`);
});

test('the strength rises and falls smoothly, repeats for the same seed, and stays between a lull and a gale', () => {
  strengths.slice(1).forEach((strength, index) => assert.ok(Math.abs(strength - strengths[index]!) / STEP < 0.5));
  assert.equal(windStrength(123.4, SEED), windStrength(123.4, SEED));
  strengths.forEach((_, index) => {
    const speed = windSpeedAt(index * STEP, SEED);
    assert.ok(speed >= WIND.breeze * 0.5 && speed <= WIND.gale);
  });
});
