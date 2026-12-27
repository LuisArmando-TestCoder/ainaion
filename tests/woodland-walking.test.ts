import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Grounds, stepped, type Walker, walkerAt, WALK, type Wish } from '../preview/woodland/walking.ts';

const AHEAD: Wish = { ahead: 1, aside: 0, isFast: false };
const FRAME = 1 / 60;
const walked = (from: Walker, heading: number, wish: Wish, frames: number, grounds: Grounds): Walker =>
  Array.from({ length: frames }).reduce<Walker>((walker) => stepped(walker, heading, wish, FRAME, grounds), from);

test('a walker goes at walking pace and keeps its height above a rolling ground', () => {
  const hills: Grounds = { heightAt: (x) => 0.6 * Math.sin(x / 5), isOpen: () => true };
  const { at } = walked(walkerAt([0, 1.7, 0], hills), 0, AHEAD, 300, hills);
  assert.ok(Math.abs(at[0] - 5 * WALK.metresPerSecond) < 0.01);
  assert.ok(Math.abs(at[1] - hills.heightAt(at[0], at[2]) - 1.7) < 0.1);
});

test('a walker stops at water, slides along it, and never climbs a wall', () => {
  const shore: Grounds = { heightAt: () => 0, isOpen: (x) => x < 3 };
  const [x, , z] = walked(walkerAt([0, 1.7, 0], shore), Math.PI / 4, AHEAD, 300, shore).at;
  assert.ok(x < 3 && x > 2.9);
  assert.ok(z > 8);
  const wall: Grounds = { heightAt: (east) => 4 * Math.max(0, east - 2), isOpen: () => true };
  assert.ok(walked(walkerAt([0, 1.7, 0], wall), 0, AHEAD, 300, wall).at[0] < 2.1);
});

test('a long pause between frames never throws the walker far, and no wish means no move', () => {
  const flat: Grounds = { heightAt: () => 0, isOpen: () => true };
  const walker = walkerAt([0, 1.7, 0], flat);
  assert.ok(stepped(walker, 0, AHEAD, 60, flat).at[0] <= WALK.metresPerSecond * WALK.longestStep + 1e-9);
  assert.deepEqual(stepped(walker, 0, { ...AHEAD, ahead: 0 }, FRAME, flat).at, [0, 1.7, 0]);
});
