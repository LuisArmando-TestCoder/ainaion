/** @central A line finds what it meets as surely as one of tiny steps does, and asks far less. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstTouch } from '../src/engine/math/first-touch.ts';

const NEAR = 0.004;
const REACH = 1;

interface Ball {
  readonly along: number;
  readonly aside: number;
  readonly wide: number;
}

const roomBeside = (balls: readonly Ball[], understates: number) => (metres: number): number => Math.min(0.3, ...balls.map(({ along, aside, wide }) => (Math.hypot(metres - along, aside) - wide) * understates));

function creeping(roomAt: (metres: number) => number): number | null {
  for (let metres = 0; metres < REACH; metres += 0.0005) if (roomAt(metres) <= NEAR) return metres;
  return null;
}

test('a leaping line never jumps over anything, however thin it is and however modest the room it is told', () => {
  for (const understates of [1, 0.5, 0.25]) for (let along = 0.15; along < 0.95; along += 0.07) for (const aside of [0, 0.01, 0.03, 0.06, 0.1]) {
    const roomAt = roomBeside([{ along, aside, wide: 0.02 }, { along: along + 0.1, aside: 0.2, wide: 0.15 }], understates);
    const [leapt, crept] = [firstTouch(roomAt, 0, REACH, NEAR), creeping(roomAt)];
    assert.equal(leapt === null, crept === null, `beside ${aside} at ${along}: ${leapt} and ${crept}`);
    if (leapt !== null && crept !== null) assert.ok(leapt <= crept + NEAR / understates + 0.001, `${leapt} past ${crept}`);
  }
});

test('along a wall a leaping line asks at most two thirds of what a walking line asks', () => {
  let asked = 0;
  const beside = (): number => (asked++, 0.03);
  assert.equal(firstTouch(beside, 0, REACH, NEAR), null);
  assert.ok(asked * 0.03 < (REACH * 2) / 3, `${asked} questions`);
});
