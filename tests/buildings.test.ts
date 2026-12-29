/** @central What stands in the land of roots, joined for the card: only parts that have triangles are listed to be drawn. */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { joinedBuildings } from '../src/engine/mesh/roots/buildings.ts';
import { farTemple } from '../src/engine/mesh/roots/far-temple-stones.ts';
import { wayLantern } from '../src/engine/mesh/roots/way-lantern.ts';

test('the card is never asked to draw a part of a building that has no triangles', () => {
  const buildings = [wayLantern([0, 0, 0]), farTemple(), wayLantern([80, 0, 0])];
  const { solid, tiles } = joinedBuildings(buildings);
  assert.ok(buildings.some(({ masonry }) => masonry.triangles.length === 0), 'no building here has an empty part, so nothing was measured');
  assert.deepEqual(tiles.filter(({ count }) => count === 0), []);
  assert.equal(tiles.reduce((sum, { count }) => sum + count, 0), solid.triangles.length);
});
