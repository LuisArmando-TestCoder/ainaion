/** @central The lanterns that lead to the hotels: each stands on the stone at the edge of a way with room over it, none lies far from the next, and the last is near the door, so whoever follows them arrives. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOTEL_PLANS } from '../src/engine/world/hotel/hotel-plan.ts';
import { apart, type Spot } from '../src/engine/world/nets/thread.ts';
import { lampsOf, lanternsOn, LIT_WAYS } from '../src/engine/world/roots/lit-ways.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';

const FARTHEST_NEXT = 60;
const { plan, stone } = shapeRoots();
const lanterns = lanternsOn(plan, stone);
const nearest = (spot: Spot, among: readonly Spot[]): number => Math.min(...among.map((other) => apart(other, spot)));

test('every lantern stands on the stone, with room for its flame', () => {
  for (const [x, y, z] of lanterns) {
    assert.ok(stone(x, y - 0.1, z) > 0, `one floats at ${x}, ${y}, ${z}`);
    assert.ok(stone(x, y + LIT_WAYS.lamp.up, z) < 0, `the flame of one is in the stone at ${x}, ${y}, ${z}`);
  }
});

test('from every lantern the next can be seen, and the door of every hotel has one before it', () => {
  lanterns.forEach((lantern, nth) => assert.ok(nearest(lantern, lanterns.filter((_, other) => other !== nth)) < FARTHEST_NEXT));
  for (const { site: { sill } } of HOTEL_PLANS) assert.ok(nearest(sill, lanterns) < FARTHEST_NEXT, `no lantern before ${sill.join()}`);
  assert.equal(lampsOf(lanterns).length, lanterns.length + 2 * HOTEL_PLANS.length);
});
