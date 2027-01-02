/** @central Distance as layers: what is near stays clear, every step away hides more without a jump, the foot of a hill is paler than its crest, and each tone is lighter than the one before it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, type Vec3 } from '../src/engine/math/index.ts';
import { distanceHides, VOLUNA_DISTANCE } from '../src/engine/world/index.ts';

const CREST = 160;
const weighed = (tone: readonly number[]): number => dot(tone as unknown as Vec3, [0.2126, 0.7152, 0.0722]);

test('near land is clear and far land fades step by step, but never wholly', () => {
  assert.ok(distanceHides(VOLUNA_DISTANCE, 60, CREST) < 0.06);
  for (let metres = 10; metres < 6000; metres += 10) {
    const [now, next] = [metres, metres + 10].map((away) => distanceHides(VOLUNA_DISTANCE, away, CREST)) as [number, number];
    assert.ok(next >= now && next - now < 0.02, `a jump at ${metres} metres`);
    assert.ok(next <= VOLUNA_DISTANCE.most);
  }
});

test('the foot of a far hill is paler than its crest', () => {
  assert.ok(distanceHides(VOLUNA_DISTANCE, 600, VOLUNA_DISTANCE.pools.over) > distanceHides(VOLUNA_DISTANCE, 600, CREST) + 0.1);
});

test('each tone of the distance is lighter than the one before it, by day and under a low sun', () => {
  const { day, lowSun } = VOLUNA_DISTANCE;
  const ladders = [[day.first, day.middle, day.last], [lowSun.first, lowSun.middle, lowSun.last.across], [lowSun.first, lowSun.middle, lowSun.last.sunward]];
  for (const [first, middle, last] of ladders) assert.ok(weighed(first!) * 1.3 < weighed(middle!) && weighed(middle!) * 1.3 < weighed(last!));
});
