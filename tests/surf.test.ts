import assert from 'node:assert/strict';
import { test } from 'node:test';
import { secondsToShore, SURF, swashAt, swashReach, swellHeight } from '../src/engine/world/surf.ts';

const SLOPE = 0.075;
const crestsAt = (seconds: number): readonly number[] => [1, 2, 3, 4].map((wave) => {
  const left = wave * SURF.seconds - seconds;
  return SURF.gravity * SLOPE * (left / 2) ** 2;
});

test('waves slow down, crowd together and grow as they come in, until they break', () => {
  const crests = crestsAt(0);
  const gaps = crests.slice(1).map((out, index) => out - crests[index]!);
  gaps.slice(1).forEach((gap, index) => assert.ok(gap > gaps[index]!));
  crests.forEach((out, index) => assert.ok(Math.abs(secondsToShore(out, SLOPE) - (index + 1) * SURF.seconds) < 1e-9));
  assert.ok(swellHeight(0.8) > swellHeight(2));
  assert.ok(Math.abs(swellHeight(0.2) - SURF.breaksAt * 0.2) < 1e-9);
});

test('a broken wave runs up the sand, comes back by its weight and is gone before the next one', () => {
  const back = (2 * SURF.throws) / (SURF.gravity * SLOPE);
  assert.ok(back < SURF.seconds, `${back.toFixed(1)} s`);
  assert.ok(Math.abs(swashAt(back / 2, SURF.throws, SLOPE) - swashReach(SURF.throws, SLOPE)) < 1e-9);
  assert.equal(swashAt(back + 0.1, SURF.throws, SLOPE), 0);
});
