import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shelveBalls } from '../src/engine/math/ball-shelf.ts';
import { sphereTouches, type Plane } from '../src/engine/math/frustum.ts';
import { keptForFew, LAST_FEW } from '../src/engine/math/last-few.ts';

test('eyes that take turns each work out their answer once', () => {
  let worked = 0;
  const near = keptForFew((before: number, now: number) => Math.abs(before - now) < 1, (eye: number) => { worked += 1; return Math.round(eye); });
  for (let picture = 0; picture < 10; picture++) for (let eye = 0; eye < LAST_FEW.eyes; eye++) assert.equal(near(eye * 10 + picture * 0.05), eye * 10);
  assert.equal(worked, LAST_FEW.eyes);
  assert.equal(near(5), 5);
  assert.equal(worked, LAST_FEW.eyes + 1);
});

test('a shelf of balls gives the very things that a ball by ball look gives, in the same order', () => {
  const balls = Array.from({ length: 400 }, (_, index) => ({ middle: [Math.sin(index) * 20, Math.cos(index * 1.7) * 20, Math.sin(index * 2.3) * 20] as const, radius: 0.2 + (index % 7) * 0.4 }));
  const shelf = shelveBalls(balls, ({ middle, radius }) => ({ middle, radius }));
  for (let turn = 0; turn < 8; turn++) {
    const planes: readonly Plane[] = [[Math.cos(turn), 0, Math.sin(turn), 2], [0, Math.cos(turn), Math.sin(turn), 5]];
    const expected = balls.filter(({ middle, radius }) => sphereTouches(planes, middle, radius));
    assert.ok(expected.length > 20 && expected.length < balls.length);
    assert.deepEqual([...shelf.inView(planes)], expected);
  }
});
