/** @central Holds that a loose page is paper: it lies over whatever is under it, comes to rest, hardly stretches, and a foot that comes down on it or a leg that goes through its place bends and moves it and never comes through. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Capsule } from '../src/engine/body/shapes.ts';
import { placedBy } from '../src/engine/math/pose.ts';
import { turnToBasis } from '../src/engine/math/quaternion.ts';
import { add, distanceBetween, dot, length, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { IN_HANDS, type Ground } from '../src/engine/physics/index.ts';
import { landedPaper, LOOSE_PAPER, type LoosePaper, steppedLoose } from '../src/engine/physics/loose-paper.ts';
import { bedUnder } from '../src/engine/physics/page-fall.ts';
import { BOOK } from '../src/engine/world/cave/cave-book.ts';
import { plainSpread, SPREAD_NET } from '../src/engine/world/cave/page-net.ts';
import { PURE } from '../src/engine/world/index.ts';

const RADIUS = 420;
const STEP = 1 / 60;
const LEVEL: Ground = { under: () => ({ radius: RADIUS }), mixAt: () => PURE.rock };
const MEADOW: Ground = { under: () => ({ radius: RADIUS }), mixAt: () => PURE.grass };
const EDGE: Ground = { under: ([x, y]) => ({ radius: RADIUS - ((x / y) * RADIUS > 0.02 ? 0.15 : 0) }), mixAt: () => PURE.wood };
const WIDE = SPREAD_NET.columns + 1;

const stepped = (paper: LoosePaper, ground: Ground, limbs: readonly Capsule[] = []): LoosePaper => steppedLoose(paper, { ground, bed: bedUnder(ground, paper.pose.at), gravity: 9.81, limbs }, STEP);

function laidOn(ground: Ground): LoosePaper {
  const pose = { at: [0, bedUnder(ground, [0, RADIUS, 0]).level + 0.2, 0] as Vec3, turn: turnToBasis([1, 0, 0], [0, 0, -1], [0, 1, 0]), size: IN_HANDS.size };
  let paper = landedPaper(ground, pose, plainSpread(0.97), { at: pose.at, turn: pose.turn, velocity: [0, -0.8, 0], spin: [0, 0, 0] });
  for (let spent = 0; spent < 2; spent += STEP) paper = stepped(paper, ground);
  return paper;
}

const pointsOf = ({ pose, spread }: LoosePaper): readonly Vec3[] => Array.from({ length: spread.length / 3 }, (_, point) => placedBy(pose, [spread[point * 3]!, spread[point * 3 + 1]!, spread[point * 3 + 2]!]));
const overGround = (paper: LoosePaper, ground: Ground): readonly number[] => pointsOf(paper).map((at) => length(at) - ground.under(at).radius);

function mostStretched(paper: LoosePaper): number {
  const points = pointsOf(paper);
  const cell = (BOOK.page.wide * 2 * IN_HANDS.size) / SPREAD_NET.columns;
  return Math.max(...points.flatMap((at, point) => ((point + 1) % WIDE === 0 ? [] : [distanceBetween(at, points[point + 1]!) / cell - 1])));
}

function depthIn({ from, to, radiusFrom }: Capsule, at: Vec3): number {
  const run = sub(to, from);
  const share = Math.max(0, Math.min(1, dot(sub(at, from), run) / dot(run, run)));
  return radiusFrom - distanceBetween(at, add(from, scale(run, share)));
}

const legAt = (x: number, high: number): readonly Capsule[] => [
  { from: [x, RADIUS + high + 0.035, -0.08], to: [x, RADIUS + high + 0.035, 0.1], radiusFrom: 0.035, radiusTo: 0.035 },
  { from: [x, RADIUS + high + 0.08, -0.08], to: [x, RADIUS + high + 0.5, -0.08], radiusFrom: 0.05, radiusTo: 0.05 },
];

test('a page comes to rest on the ground, as large as in the hand, and keeps a little of its bow', () => {
  const paper = laidOn(LEVEL);
  const heights = overGround(paper, LEVEL);
  assert.equal(paper.pose.size, IN_HANDS.size);
  assert.ok(paper.quickness < 0.01, `it still moves at ${paper.quickness} m a second`);
  assert.ok(Math.min(...heights) > 0 && Math.max(...heights) < 0.04, `it lies between ${Math.min(...heights)} and ${Math.max(...heights)} m`);
  assert.ok(Math.max(...heights) > LOOSE_PAPER.lies * 2, 'it is as flat as a board');
});

test('a page over an edge hangs down over it and lies on both sides', () => {
  const paper = laidOn(EDGE);
  const heights = pointsOf(paper).map((at) => length(at) - RADIUS);
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.08, 'it bridges the edge like a board');
  assert.ok(mostStretched(paper) < 0.04);
});

for (const [name, ground] of [['bare ground', LEVEL], ['a meadow', MEADOW]] as const) {
  test(`a leg that treads on a page on ${name} and drags on never comes through it and hardly stretches it`, () => {
    let paper = laidOn(ground);
    const start = paper.pose.at;
    let moved = 0;
    for (let step = 0; step < 150; step++) {
      const spent = step * STEP;
      const limbs = spent < 0.3 ? legAt(0.1 - (0.3 - spent) * 1.5, (0.3 - spent) * 0.6) : spent < 1.2 ? legAt(0.1, 0) : legAt(0.1 + (spent - 1.2) * 1.2, 0);
      paper = stepped(paper, ground, limbs);
      moved = Math.max(moved, distanceBetween(start, paper.pose.at));
      const heights = overGround(paper, ground);
      const through = pointsOf(paper).map((at, point) => (heights[point]! < LOOSE_PAPER.lies / 2 ? 0 : Math.max(...limbs.map((limb) => depthIn(limb, at)))));
      assert.ok(Math.max(...through) < 0.004, `${(Math.max(...through) * 1000).toFixed(1)} mm of paper are in the leg at ${spent.toFixed(2)}`);
      assert.ok(mostStretched(paper) < 0.12, `it is stretched by ${mostStretched(paper)}`);
    }
    assert.ok(moved > 0.05, 'the leg did not move it');
  });
}

test('the same page lives the same moment twice', () => {
  const paper = laidOn(LEVEL);
  const [once, again] = [0, 1].map(() => stepped(paper, LEVEL, legAt(0.1, 0.01)));
  assert.deepEqual(once!.sheet.at, again!.sheet.at);
});
