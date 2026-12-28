/** @central Holds the villages in the walls of the rift to their rules: every village has its windows, each lies on bare steep wall and never on a root, no two crowd each other, and the same world always cuts the same ones. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutWindows, WALL_WINDOW_FLOATS } from '../src/engine/mesh/roots/wall-windows.ts';
import { gorgeStone, intoWall } from '../src/engine/world/roots/gorge.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { holdsWindow, villagePlaces, villageShare, WALL_VILLAGES } from '../src/engine/world/roots/wall-villages.ts';

function skinOfWalls(): { corners: Float32Array; normals: Float32Array } {
  const spots = villagePlaces().flatMap(({ side, y, z }) => Array.from({ length: 24 * 56 }, (_, index): Spot => {
    const [high, along] = [y - 12 + (index % 24), z - 28 + Math.floor(index / 24)];
    let [air, wall] = [0, 260];
    for (let halving = 0; halving < 24; halving++) {
      const middle = (air + wall) / 2;
      if (gorgeStone(side * middle, high, along) < 0) air = middle;
      else wall = middle;
    }
    return [side * wall, high, along];
  }));
  return { corners: Float32Array.from(spots.flat()), normals: Float32Array.from(spots.flatMap(([x]) => [-Math.sign(x), 0, 0])) };
}

const skin = skinOfWalls();
const windows = cutWindows(skin);
const spots = Array.from({ length: windows.length / WALL_WINDOW_FLOATS }, (_, index) => [...windows.subarray(index * WALL_WINDOW_FLOATS, index * WALL_WINDOW_FLOATS + 3)] as unknown as Spot);

test('every village has all its windows', () => {
  for (const place of villagePlaces()) assert.equal(spots.filter((spot) => villageShare(place, spot) > 0).length, WALL_VILLAGES.windows);
});

test('every window lies on the wall and not on what grows from it', () => {
  for (const spot of spots) assert.ok(Math.abs(intoWall(...spot)) < 30 && holdsWindow(spot, 0), `${spot}`);
  assert.ok(!holdsWindow([0, 0, 100], 0));
  assert.ok(!holdsWindow(spots[0]!, 0.9));
});

test('no two windows crowd each other', () => {
  spots.forEach((one, index) => spots.slice(index + 1).forEach((other) => assert.ok(Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]) >= WALL_VILLAGES.apart - 1e-3)));
});

test('the same skin always gets the same windows', () => assert.deepEqual(cutWindows(skin), windows));
