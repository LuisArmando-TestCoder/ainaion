/** @central The white flowers that lead through the rift: every one stands on the stone, each tuft has the next in sight, and a trail reaches the door of every hotel, the great cave and the rim. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOTEL_PLANS } from '../src/engine/world/hotel/hotel-plan.ts';
import { apart, type Spot } from '../src/engine/world/nets/thread.ts';
import { lightTufts } from '../src/engine/world/roots/light-flowers.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';

const FARTHEST_NEXT = 24;
const { plan, stone } = shapeRoots();
const sown = lightTufts(plan, stone);
const tufts = sown.map(({ at }) => at);
const nearest = (spot: Spot, among: readonly Spot[]): number => among.reduce((least, other) => Math.min(least, apart(other, spot)), Infinity);

test('every light flower stands on the stone', () => {
  for (const { at: [x, y, z] } of sown.flatMap(({ flowers }) => flowers)) assert.ok(stone(x, y - 0.1, z) > 0 && stone(x, y + 0.1, z) < 0, `one floats or is buried at ${x}, ${y}, ${z}`);
});

test('the trails lead tuft by tuft from the mouth of the rift to its places', () => {
  tufts.forEach((tuft, nth) => assert.ok(nearest(tuft, tufts.filter((_, other) => other !== nth)) < FARTHEST_NEXT, `a tuft stands alone at ${tuft.join()}`));
  const places = [plan.way.points[0]!.at, plan.descent.points.at(-1)!.at, plan.climb.points.at(-1)!.at, ...HOTEL_PLANS.map(({ site: { sill } }) => sill)];
  for (const place of places) assert.ok(nearest(place, tufts) < FARTHEST_NEXT, `no trail reaches ${place.join()}`);
});
