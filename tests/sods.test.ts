/** @central A lawn has no bald patch. These tests hold that sods lie over any ground without a gap or a double, across every seam and on every slope, that each comes out of its packing where it lay, that the runs handed to the card are whole and hold what lies near, and that the beds of the sanctuaries are covered to the stone and nowhere on it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runsWithin } from '../src/engine/gpu/sower.ts';
import { MOST_RUNS } from '../src/engine/gpu/shaders/sods.wgsl.ts';
import { sodReach } from '../src/engine/gpu/sod-grass.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { pavingOf, turnOf } from '../src/engine/world/sanctuary-paving.ts';
import { lawnOf } from '../src/engine/mesh/sanctuary/lawn.ts';
import { bladeFoot, laySods, type Sod, SODS, sodsOver, type Triangle } from '../src/engine/mesh/strewn/sods.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { ROOTED } from '../src/engine/world/rooted.ts';
import { floorAt, isOpenFloor } from '../src/engine/world/sanctuary-plan.ts';
import { SEA_RADIUS, sanctuariesOf } from '../src/engine/world/sanctuary-site.ts';
import { sodsLaid } from './support/hovering.ts';

const EVERYWHERE = () => ({ tall: 1, grows: 1, light: 1 });
const SIDE = 12;
const CELLS = 7;

function hillOf(climbs: number): readonly Triangle[] {
  const at = (column: number, row: number): Vec3 => {
    const [x, z] = [(column / CELLS) * SIDE, (row / CELLS) * SIDE];
    return [x, x * climbs + 0.4 * Math.sin(x * 1.3 + z), z];
  };
  return Array.from({ length: CELLS * CELLS }, (_, cell) => [cell % CELLS, Math.floor(cell / CELLS)] as const).flatMap(([i, k]): readonly Triangle[] => [
    [at(i, k), at(i, k + 1), at(i + 1, k)],
    [at(i + 1, k), at(i, k + 1), at(i + 1, k + 1)],
  ]);
}

const laidOver = (climbs: number): readonly Sod[] => hillOf(climbs).flatMap((triangle) => [...sodsOver(triangle, EVERYWHERE)]);
const squareOf = ({ at: [x, , z] }: Pick<Sod, 'at'>): string => `${Math.floor(x / SODS.metres)} ${Math.floor(z / SODS.metres)}`;

test('on any slope and across every seam each square of the ground has one sod, neither none nor two', () => {
  const middles = Array.from({ length: Math.floor(SIDE / SODS.metres) }, (_, cell) => cell);
  for (const climbs of [0, 0.6, 1.6]) {
    const squares = laidOver(climbs).map(squareOf);
    const known = new Set(squares);
    assert.equal(known.size, squares.length, 'two sods share a square');
    for (const i of middles) for (const k of middles) assert.ok(known.has(`${i} ${k}`), `no sod at ${i}, ${k} where the ground climbs ${climbs}`);
  }
});

test('a foot anywhere on its sod stands in the ground under it', () => {
  const plane: Triangle = [[0, 0, 0], [0, 2, 9], [9, 6, 0]];
  for (const sod of sodsOver(plane, EVERYWHERE)) for (const part of [[0, 0], [-0.5, 0.5], [0.5, 0.5]] as const) {
    const [x, y, z] = bladeFoot(sod, [part[0] * SODS.metres, part[1] * SODS.metres]);
    const sunk = (x * 6) / 9 + (z * 2) / 9 - y;
    assert.ok(sunk >= ROOTED.sinks - 1e-6 && sunk < 0.1, `${sunk.toFixed(3)} m deep`);
  }
});

test('sods come out of their packing where they lay, in runs that are whole and hold them', () => {
  const sods = laidOver(0.6);
  const laid = laySods(sods, 0.1);
  const packed = sodsLaid(laid);
  assert.deepEqual(packed.map(squareOf).toSorted(), sods.map(squareOf).toSorted());
  let next = 0;
  for (const { first, count, centre, radius } of laid.runs) {
    assert.equal(first, next);
    assert.ok(count > 0 && count <= SODS.run);
    for (const { at } of packed.slice(first, first + count)) assert.ok(distanceBetween(at, centre) <= radius);
    next += count;
  }
  assert.equal(next, sods.length);
});

test('every run that reaches into the grass round a being is sown, the nearest first', () => {
  const { runs } = laySods(laidOver(0), 0);
  const spot: Vec3 = [3, 0, 3];
  const near = runsWithin({ runs: [runs] }, [spot], 0, 4);
  assert.equal(near.length, runs.filter(({ centre, radius }) => distanceBetween(centre, spot) - radius < 4).length);
  const metres = near.map(({ centre }) => distanceBetween(centre, spot));
  assert.deepEqual(metres, metres.toSorted((one, other) => one - other));
});

for (const { plan } of sanctuariesOf(WORLD_SEED).slice(0, 4)) {
  test(`the beds of a ${plan.family} bear the grass of the meadows, on its floor and never in its stone`, () => {
    const laid = lawnOf(plan);
    const sods = sodsLaid(laid);
    assert.ok(sods.length > 5000, `${sods.length} sods`);
    assert.ok(runsWithin({ runs: [laid.runs] }, [[0, 0, 0]], 0, sodReach(SEA_RADIUS)).length < MOST_RUNS);
    for (const { at: [x, y, z] } of sods) {
      const [radius, angle] = [Math.hypot(x, z), Math.atan2(z, x)];
      assert.ok(Math.abs(y - floorAt(plan, radius)) < 1e-4);
      assert.ok(isOpenFloor(plan, radius, angle, 0), `a sod lies in the stone at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  });

  test(`no paver painted as turf in a ${plan.family} is left bald`, () => {
    const sown = new Set(sodsLaid(lawnOf(plan)).map(({ at: [x, , z] }) => `${Math.floor(x / SODS.metres)} ${Math.floor(z / SODS.metres)}`));
    const isSown = (x: number, z: number): boolean => [-1, 0, 1].some((aside) => [-1, 0, 1].some((ahead) => sown.has(`${Math.floor(x / SODS.metres) + aside} ${Math.floor(z / SODS.metres) + ahead}`)));
    for (const row of pavingOf(plan).flat()) for (let index = 0; index < row.count; index++) {
      if (!row.isBed(index)) continue;
      const [radius, angle] = [(row.inner + row.outer) / 2, turnOf(row, index + 0.5)];
      assert.ok(isSown(Math.cos(angle) * radius, Math.sin(angle) * radius), `a bald paver ${radius.toFixed(1)} m out`);
    }
  });
}
