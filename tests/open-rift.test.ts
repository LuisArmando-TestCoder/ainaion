/** @central The rift is open: beside the ways through it no air is shut in, so no little room hides in a bulb of stone among the roots. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planRoots, shapeRoots, type Spot } from '../src/engine/world/index.ts';

const SEARCH = { every: 3, beside: 20, step: 4, over: 2, reach: 16, stride: 2, ways: 20, leastOpen: 2 } as const;

const { stone } = shapeRoots();
const lookout: readonly Spot[] = Array.from({ length: SEARCH.ways }, (_, nth): Spot => {
  const high = 1 - (2 * nth + 1) / SEARCH.ways;
  const wide = Math.sqrt(1 - high * high);
  const turn = nth * Math.PI * (3 - Math.sqrt(5));
  return [wide * Math.cos(turn), high, wide * Math.sin(turn)];
});

const isOpenToward = ([x, y, z]: Spot, [dx, dy, dz]: Spot): boolean => {
  for (let metres = SEARCH.stride; metres < SEARCH.reach; metres += SEARCH.stride) if (stone(x + dx * metres, y + dy * metres, z + dz * metres) > 0) return false;
  return true;
};

test('no room is shut in the stone beside the way through the rift', () => {
  const { beside, step, over, every, leastOpen } = SEARCH;
  let looked = 0;
  for (const { at: [x, y, z] } of planRoots().way.points.filter((_, nth) => nth % every === 0)) {
    for (let dx = -beside; dx <= beside; dx += step) for (let dz = -beside; dz <= beside; dz += step) {
      const spot: Spot = [x + dx, y + over, z + dz];
      if (stone(...spot) > -1) continue;
      looked += 1;
      assert.ok(lookout.filter((way) => isOpenToward(spot, way)).length >= leastOpen, `a room is shut in at ${spot.map(Math.round).join()}`);
    }
  }
  assert.ok(looked > 1000, `${looked} spots`);
});
