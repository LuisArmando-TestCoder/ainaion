/** @central A body that stands still asks the walls round it little, and is never the last to know that one of them has moved. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFeltMemory, FELT_AGAIN } from '../src/engine/physics/felt-again.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { gapToward, solidIn } from '../src/engine/physics/surface.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { EAST, NORTH, pointAt } from './support/terrains.ts';

const STEP = 1 / 60;
const LONGEST = FELT_AGAIN.lasts.least + FELT_AGAIN.lasts.step * FELT_AGAIN.lasts.lengths;
const REACH = 0.8;
const CHEST = pointAt(0, 0, 1);

function besideAWall(): { readonly ground: Ground; readonly asked: () => number; readonly moveTo: (east: number) => void } {
  let [wall, count] = [0.4, 0];
  const ground: Ground = { under: () => ({ radius: 420 }), isSolid: (point) => (count++, point[0] > wall) };
  return { ground, asked: () => count, moveTo: (east) => (wall = east) };
}

test('whoever stands still asks a quarter of the questions, and gets the same answers', () => {
  const [{ ground, asked }, afresh] = [besideAWall(), besideAWall()];
  const memory = createFeltMemory();
  for (let step = 0; step < 120; step++) {
    memory.pass(STEP);
    for (const toward of [EAST, NORTH]) assert.equal(gapToward(solidIn(memory.over(ground)), CHEST, toward, REACH), gapToward(solidIn(afresh.ground), CHEST, toward, REACH));
  }
  assert.ok(asked() * 10 < afresh.asked(), `${asked()} against ${afresh.asked()}`);
});

test('a wall that moves is felt where it is now within a moment, and then everything is asked anew', () => {
  const { ground, asked, moveTo } = besideAWall();
  const memory = createFeltMemory();
  const felt = (toward: Vec3, height: number): number | null => gapToward(solidIn(memory.over(ground)), pointAt(0, 0, height), toward, REACH);
  for (let step = 0; step < 30; step++) {
    memory.pass(STEP);
    felt(EAST, 1);
  }
  moveTo(0.2);
  const wasFelt = Array.from({ length: Math.ceil(LONGEST / STEP) + 1 }, () => {
    memory.pass(STEP);
    return felt(EAST, 1)!;
  });
  assert.ok(Math.abs(wasFelt.at(-1)! - 0.2) < 0.01, `it is still felt at ${wasFelt.at(-1)}`);
  felt(EAST, 1.3);
  const before = asked();
  moveTo(0.3);
  for (let step = 0; step * STEP < LONGEST + STEP; step++) {
    memory.pass(STEP);
    felt(EAST, 1);
  }
  assert.ok(Math.abs(felt(EAST, 1.3)! - 0.3) < 0.01 && asked() > before);
});

test('a ground made into another does not answer with what was felt on the first', () => {
  const memory = createFeltMemory();
  const { ground } = besideAWall();
  const lent = memory.over(ground);
  assert.ok(solidIn(lent).feltAgain);
  assert.equal(solidIn({ ...lent, under: () => ({ radius: 421 }) }).feltAgain, undefined);
});

test('going back in time takes the memory back too', () => {
  const { ground, moveTo } = besideAWall();
  const memory = createFeltMemory();
  const felt = (): number | null => gapToward(solidIn(memory.over(ground)), CHEST, EAST, REACH);
  const first = felt();
  const restore = memory.keep();
  memory.pass(1);
  moveTo(0.1);
  felt();
  restore();
  assert.equal(felt(), first);
});

test('a breathing body asks little too, and feels the wall to the millimetre', () => {
  const [{ ground, asked }, afresh] = [besideAWall(), besideAWall()];
  const memory = createFeltMemory();
  for (let step = 0; step < 120; step++) {
    memory.pass(STEP);
    const chest = pointAt(0.0004 * Math.sin(step / 9), 0, 1 + 0.002 * Math.sin(step / 20));
    const [known, real] = [memory.over(ground), afresh.ground].map((land) => gapToward(solidIn(land), chest, EAST, REACH)!) as [number, number];
    assert.ok(Math.abs(known - real) < 0.003, `${known} instead of ${real}`);
  }
  assert.ok(asked() * 3 < afresh.asked(), `${asked()} against ${afresh.asked()}`);
});

test('whoever walks past open air asks little more than half, and still feels a thin post within a twentieth of a second', () => {
  const pace = 1.4 * STEP;
  const walks = (post: number): { readonly asked: () => number; readonly metAfter: number } => {
    let count = 0;
    const ground: Ground = { under: () => ({ radius: 420 }), isSolid: (point) => (count++, Math.abs(point[1] - post) < 0.02 && point[0] > 0.45 && point[0] < 0.56) };
    const memory = createFeltMemory();
    const met = Array.from({ length: 60 }, (_, step) => {
      const at = pointAt(0, step * pace, 1);
      memory.pass(STEP, at);
      return gapToward(solidIn(memory.over(ground)), at, EAST, REACH) !== null;
    });
    return { asked: () => count, metAfter: met.indexOf(true) };
  };
  const [open, beside] = [walks(Infinity), walks(0.5)];
  const arrives = Math.ceil((0.5 - 0.02) / pace);
  assert.ok(open.asked() * 5 < 60 * 9 * 3, `${open.asked()} questions`);
  assert.ok(beside.metAfter >= arrives && beside.metAfter <= arrives + 3, `met at step ${beside.metAfter}, there from step ${arrives}`);
});
