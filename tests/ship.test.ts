/** @central The ship's assembly: joined, mirrored, sound and cheap. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOST_SHIPS } from '../src/engine/gpu/shaders/ship.wgsl.ts';
import { FLOCK } from '../src/engine/life/ship-flock.ts';
import { PRISM_FLOATS, prismFloats } from '../src/engine/gpu/ship-pass.ts';
import type { Prism, PrismEnd } from '../src/engine/world/prism.ts';
import { SHIP, SHIP_FLAMES, SHIP_REACH, HULL_TRIANGLES, type ShipPaint } from '../src/engine/world/ship.ts';

type Part = Prism<ShipPaint>;
const TRIANGLE_BUDGET = 2500;
const AXES = [0, 1, 2] as const;

function boundsOf({ from, to, across }: Part): readonly (readonly [number, number])[] {
  const reach = ({ half }: PrismEnd, axis: number): number => (axis === (across === 'x' ? 0 : 2) ? half[0] : half[1]);
  return AXES.map((axis) => [Math.min(from.at[axis] - reach(from, axis), to.at[axis] - reach(to, axis)), Math.max(from.at[axis] + reach(from, axis), to.at[axis] + reach(to, axis))]);
}

function touch(a: Part, b: Part): boolean {
  const [one, two] = [boundsOf(a), boundsOf(b)];
  return AXES.every((axis) => one[axis]![0] <= two[axis]![1] && two[axis]![0] <= one[axis]![1]);
}

test('every shape reaches the hull through shapes it touches', () => {
  const reached = new Set<Part>([SHIP[0]!]);
  for (const part of reached) SHIP.filter((other) => touch(part, other)).forEach((other) => reached.add(other));
  assert.equal(reached.size, SHIP.length);
});

test('the left side mirrors the right', () => {
  const key = ({ from, to, paint, form }: Part, side: number): string => JSON.stringify([from.at, to.at].map(([x, y, z]) => [x * side + 0, y, z])) + paint + form;
  const keys = new Set(SHIP.map((part) => key(part, 1)));
  SHIP.forEach((part) => assert.ok(keys.has(key(part, -1))));
});

test('every shape has length and thickness', () => {
  for (const { from, to } of SHIP) {
    assert.ok(Math.hypot(...AXES.map((axis) => to.at[axis] - from.at[axis])) > 0.05);
    [...from.half, ...to.half].forEach((half) => assert.ok(half > 0));
  }
});

test('each flame leaves the end of a glowing nozzle', () => {
  const mouths = SHIP.filter(({ paint }) => paint === 'hot').map(({ to }) => to.at);
  for (const [x, y, z] of SHIP_FLAMES) assert.ok(mouths.some((mouth) => mouth[0] === x && mouth[1] === y && mouth[2] - z > 0 && mouth[2] - z < 0.2));
});

test('the ship stays cheap', () => assert.ok(HULL_TRIANGLES <= TRIANGLE_BUDGET, `${HULL_TRIANGLES} triangles`));

test('SHIP_REACH holds the whole ship', () => {
  const farthest = Math.max(...SHIP.flatMap(({ from, to }) => [from, to]).map(({ at }) => Math.hypot(...AXES.map((axis) => at[axis]))));
  assert.ok(farthest <= SHIP_REACH);
});

test('every shape is sent to the GPU once', () => {
  assert.equal(prismFloats(SHIP).length / PRISM_FLOATS, SHIP.length);
});

test('the whole flock fits what the GPU holds', () => assert.ok(FLOCK.ships <= MOST_SHIPS));
