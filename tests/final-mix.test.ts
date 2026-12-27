/** @central One stereo sound that cannot tear: whatever the world and the music add up to stays below full scale, quiet sounds pass unchanged, and only so many short sounds play at a time. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heardShare, RUNG_OUT } from '../src/app/audio/falloff.ts';
import { ceilingAt, createRoom, FINAL_MIX, limiterLifts, noiseLevelAt, placedLiftAt } from '../src/app/audio/final-mix.ts';

test('the ceiling leaves quiet sound alone and never reaches full scale', () => {
  [-0.7, -0.2, 0, 0.3, FINAL_MIX.roundsFrom].forEach((value) => assert.equal(ceilingAt(value), value));
  const loud = Array.from({ length: 400 }, (_, index) => ceilingAt(index / 100));
  loud.forEach((value, index) => assert.ok(value < 1 && value >= (loud[index - 1] ?? 0)));
  assert.equal(ceilingAt(-3), -ceilingAt(3));
});

test('the limiter gives back exactly the loudness it adds', () => {
  assert.equal(FINAL_MIX.limiter.knee, 0);
  assert.ok(Math.abs(limiterLifts({ threshold: -20, ratio: 20 }) - 10 ** (11.4 / 20)) < 1e-9);
});

test('a room admits no more sounds than it holds until one of them ends', () => {
  const room = createRoom(2);
  assert.deepEqual([room.admits(0, 1), room.admits(0, 3), room.admits(0.5, 4)], [true, true, false]);
  assert.equal(room.admits(1, 4), true);
  assert.equal(room.admits(2, 5), false);
});

test('noise keeps its loudness in every band when the rate changes', () => {
  assert.equal(noiseLevelAt(FINAL_MIX.tunedAt), 1);
  assert.equal(placedLiftAt(FINAL_MIX.tunedAt), 1);
  assert.ok(Math.abs(noiseLevelAt(24000) ** 2 - 0.5) < 1e-12);
});

test('a bell is let go once it has rung out, at the pace it always had', () => {
  const [peak, rest] = [0.07, 1e-5];
  assert.ok(Math.abs(peak * (rest / peak) ** heardShare(peak, rest) - peak * RUNG_OUT) < 1e-9);
  assert.equal(heardShare(0.001, 0.0009), 1);
});
