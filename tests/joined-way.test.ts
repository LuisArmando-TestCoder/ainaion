/** @central A way that joins two places keeps its promises on made-up ground of any kind: it begins and ends where it was told to, leaves and arrives straight on, touches nothing that is not free, has no gap and no sharp corner, says so when there is no way, and turns to another end when the nearest is shut in. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/index.ts';
import { JOINED_WAY, joinWayPatiently, type WayEnd, type WayGround } from '../src/engine/world/trails/index.ts';
import type { Flat } from '../src/engine/world/woodland/stream.ts';
import { createRng } from '../src/engine/rng/rng.ts';

const { every, straight, room } = JOINED_WAY;
const SHARPEST = 0.35;
const GOAL: WayEnd = { at: [150, 40], leaves: [-1, 0] };
const START: WayEnd = { at: [0, 0], leaves: [0, 1] };
const metres = (a: Flat, b: Flat): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const offRound = (at: Flat, middle: Flat, radius: number): number => metres(at, middle) - radius;
const offBox = ([x, z]: Flat, [x0, x1, z0, z1]: readonly [number, number, number, number]): number => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
const groundOff = (away: (at: Flat) => number, seed = 1): WayGround => ({ isFree: (at, wide) => away(at) > wide, seed });
const joined = (from: WayEnd, ends: readonly WayEnd[], ground: WayGround) => hurried(joinWayPatiently(from, ends, ground));

function assertGood(way: readonly Flat[] | undefined, from: WayEnd, to: WayEnd, away: (at: Flat) => number): void {
  assert.ok(way, 'there is no way');
  assert.ok(metres(way[0]!, from.at) < 1e-6 && metres(way.at(-1)!, to.at) < 1e-6, 'it does not reach from end to end');
  const steps = way.slice(1).map((at, index) => metres(at, way[index]!));
  assert.ok(Math.max(...steps) < every * 1.1, `a gap of ${Math.max(...steps).toFixed(2)} m`);
  const closest = Math.min(...way.map(away));
  assert.ok(closest > room - 1, `it comes within ${closest.toFixed(2)} m of what stands there`);
  const headings = way.slice(1).map(([x, z], index) => Math.atan2(z - way[index]![1], x - way[index]![0]));
  const turns = headings.slice(1).map((heading, index) => Math.abs(Math.atan2(Math.sin(heading - headings[index]!), Math.cos(heading - headings[index]!))));
  const sharpest = turns.indexOf(Math.max(...turns));
  assert.ok(turns[sharpest]! < SHARPEST, `a corner of ${turns[sharpest]!.toFixed(2)} at step ${sharpest} of ${turns.length}`);
  [from, to].filter(({ leaves }) => leaves).forEach(({ at }) => assert.ok(way.filter((point) => metres(point, at) < 2).length <= 3, 'it crosses its own end'));
  ([[from, way], [to, way.toReversed()]] as const).filter(([{ leaves }]) => leaves).forEach(([{ at, leaves }, line]) => line.slice(0, Math.floor(straight / 3 / every)).forEach((point) => {
    const aside = Math.abs((point[0] - at[0]) * leaves![1] - (point[1] - at[1]) * leaves![0]) / Math.hypot(...leaves!);
    assert.ok(aside < 0.05, `${aside.toFixed(2)} m aside where it should run straight`);
  }));
}

const GROUNDS: Readonly<Record<string, (at: Flat) => number>> = {
  'open ground': () => Infinity,
  'a wall with one opening': (at) => Math.min(offBox(at, [70, 73, -200, 60]), offBox(at, [70, 73, 78, 400])),
  'a fence no thicker than a hand': (at) => offBox(at, [70, 70.1, -200, 60]),
  'a tower right before the gate': (at) => offRound(at, [4, 30], 12),
  'a yard open only to the back': (at) => Math.min(offBox(at, [-20, 60, 34, 37]), offBox(at, [57, 60, -30, 37]), offBox(at, [-20, -17, -10, 37])),
};

Object.entries(GROUNDS).forEach(([name, away]) => test(`a way over ${name}`, () => assertGood(joined(START, [GOAL], groundOff(away)), START, GOAL, away)));

test('ways between ends that lie and face anywhere, among round things strewn anywhere', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const dice = createRng(seed);
    const end = (x: number): WayEnd => {
      const turn = dice() * 2 * Math.PI;
      return { at: [x + 20 * dice(), 100 * dice()], leaves: [Math.cos(turn), Math.sin(turn)] };
    };
    const [from, to] = [end(0), end(160)];
    const things = Array.from({ length: 14 }, () => ({ middle: [20 + 140 * dice(), 140 * dice() - 20] as Flat, radius: 2 + 7 * dice() }))
      .filter(({ middle, radius }) => [from, to].every(({ at }) => offRound(at, middle, radius) > straight + 2 * room + JOINED_WAY.net));
    const away = (at: Flat): number => Math.min(...things.map(({ middle, radius }) => offRound(at, middle, radius)));
    assertGood(joined(from, [to], groundOff(away, seed)), from, to, away);
  }
});

test('the same question has the same answer', () => assert.deepEqual(joined(START, [GOAL], groundOff(() => Infinity)), joined(START, [GOAL], groundOff(() => Infinity))));

test('where nothing leads through it says so, and it goes to another end when the nearest is shut in', () => {
  const moat = (at: Flat): number => Math.abs(metres(at, GOAL.at) - 30) - 4;
  assert.equal(joined(START, [GOAL], groundOff(moat)), undefined);
  const other: WayEnd = { at: [-160, 40] };
  assertGood(joined(START, [GOAL, other], groundOff(moat)), START, other, moat);
});
