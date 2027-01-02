/** @central The song of the two white giants fits the time they stand together, keeps to pure harmonies, and leaves brass and middles to the great one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hertzOf } from '../src/engine/music/index.ts';
import { DUET, DUET_NOTES, type DuetNote, duetNotesBetween, type Singer } from '../src/game/duet.ts';

const sungBy = (singer: Singer): readonly DuetNote[] => DUET_NOTES.filter((note) => note.singer === singer);
const highest = (notes: readonly DuetNote[]): number => Math.max(...notes.flatMap(({ pitches }) => pitches.map(hertzOf)));
const lowest = (notes: readonly DuetNote[]): number => Math.min(...notes.flatMap(({ pitches }) => pitches.map(hertzOf)));

test('the song opens with air alone and has died away before the great one walks on', () => {
  assert.ok(DUET_NOTES.every(({ at, seconds }) => at >= DUET.airFirst && at + seconds <= DUET.seconds));
});

test('the great one sings in the middle with brass, the little one high above and without it', () => {
  assert.ok(sungBy('big').some(({ voice }) => voice === 'brass'));
  assert.ok(sungBy('little').every(({ voice }) => voice !== 'brass'));
  assert.ok(lowest(sungBy('big')) >= 110 && highest(sungBy('big').filter(({ voice }) => voice === 'whale')) <= 450);
  assert.ok(lowest(sungBy('little')) >= 880);
});

test('the little one answers after the great one in each of the four rounds', () => {
  const calls = sungBy('big').filter(({ voice }) => voice === 'whale');
  const answers = sungBy('little').filter(({ voice }) => voice === 'whale');
  assert.equal(calls.length, 4);
  calls.forEach((call, round) => assert.ok(answers[round]!.at >= call.at + call.seconds));
});

test('notes that sound together stand in small whole ratios', () => {
  const PURE = [1, 6 / 5, 5 / 4, 4 / 3, 3 / 2, 8 / 5, 5 / 3];
  const chords = DUET_NOTES.filter(({ voice }) => voice === 'choir' || voice === 'brass' || voice === 'whale');
  const within = (ratio: number): number => ratio / 2 ** Math.floor(Math.log2(ratio) + 1e-9);
  chords.forEach((one) =>
    chords.filter((other) => other.at < one.at + one.seconds && one.at < other.at + other.seconds).forEach((other) =>
      one.pitches.forEach((a) => other.pitches.forEach((b) => a <= b && assert.ok(PURE.some((pure) => Math.abs(within(hertzOf(b) / hertzOf(a)) - pure) < 1e-6), `${a} ${b}`)))));
});

test('reading the song step by step gives every note once', () => {
  const step = 0.25;
  const read = Array.from({ length: DUET.seconds / step }, (_, index) => duetNotesBetween(index * step, (index + 1) * step)).flat();
  assert.deepEqual(read, [...DUET_NOTES].sort((a, b) => a.at - b.at || read.indexOf(a) - read.indexOf(b)));
});
