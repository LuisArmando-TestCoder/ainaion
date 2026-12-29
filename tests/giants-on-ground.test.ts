import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundBelowPatiently } from '../src/engine/mesh/roots/ground-below.ts';
import { JUNGLE_ROW_FLOATS, sowJunglePatiently } from '../src/engine/mesh/roots/jungle-sown.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { isGiant, JUNGLE_LAND, plainAt } from '../src/engine/world/index.ts';
import { surfaceRootsOf } from '../src/engine/mesh/roots/tree-trunk.ts';
import { LAY_FLOATS, laidOn, layRound } from '../src/engine/world/roots/ground-lay.ts';
import { planTree } from '../src/engine/world/roots/jungle-trees.ts';
import { groundRound, holdsGiant } from '../src/engine/world/roots/jungle.ts';

const RIVER = { middle: 330, half: 14, deep: 9 } as const;
const [step, across] = [4, 80];
const groundAt = (x: number, z: number): number => plainAt(x, z) - RIVER.deep * Math.max(0, 1 - Math.abs(x - RIVER.middle) / RIVER.half);

const [corners, normals] = [new Float32Array(across * across * 3), new Float32Array(across * across * 3)];
const triangles: number[] = [];
for (let row = 0; row < across; row++) for (let column = 0; column < across; column++) {
  const at = row * across + column;
  const [x, z] = [200 + column * step, 60 + row * step];
  corners.set([x, groundAt(x, z), z], at * 3);
  normals.set([0, 1, 0], at * 3);
  if (row && column) triangles.push(at, at - 1, at - across, at - 1, at - across - 1, at - across);
}
const solid = { corners, normals, triangles: Uint32Array.from(triangles) };

test('the ground is read off the triangles one walks on, river beds and all', () => {
  const below = hurried(groundBelowPatiently(solid));
  for (const [x, z] of [[RIVER.middle, 150], [RIVER.middle + 5, 203], [260, 121]] as const) assert.ok(Math.abs(below(x, groundAt(x, z), z) - groundAt(x, z)) < 1.5, `${x}, ${z}`);
});

const GAP = 0.45;
const FAR_FROM_FOOT = 8;
const below = hurried(groundBelowPatiently(solid));

test('no giant stands where the ground falls away under its buttresses, and its roots know how deep the bed lies', () => {
  const { rows, runs, lays } = hurried(sowJunglePatiently(solid, []));
  const giants = runs.flatMap(({ kind, form, first, count }) => (isGiant(kind) ? Array.from({ length: count }, (_, index) => ({ plan: planTree(kind, form), row: rows.subarray((first + index) * JUNGLE_ROW_FLOATS, (first + index + 1) * JUNGLE_ROW_FLOATS) })) : []));
  assert.ok(giants.length > 20);
  for (const { plan, row } of giants) {
    const [x, y, z, turn, size] = row as unknown as [number, number, number, number, number];
    assert.ok(holdsGiant(groundRound([x, y, z], JUNGLE_LAND.rootsReach * size, below)));
    const lay = lays.subarray(row[12]! * LAY_FLOATS, (row[12]! + 1) * LAY_FLOATS);
    for (const { points, girths } of surfaceRootsOf(plan, 1)) points.forEach(([rootX, rootY, rootZ], step) => {
      const [laidX, laidY, laidZ] = laidOn(lay, [rootX * Math.cos(turn) - rootZ * Math.sin(turn), rootY, rootX * Math.sin(turn) + rootZ * Math.cos(turn)]);
      const [atX, atY, atZ] = [x + laidX * size, y + laidY * size, z + laidZ * size];
      const gap = atY - girths[step]! * size - below(atX, atY, atZ);
      assert.ok(gap < GAP, `a root hangs ${gap.toFixed(2)} m over the ground at ${atX.toFixed(0)}, ${atZ.toFixed(0)}`);
    });
  }
});

const EDGE = { out: FAR_FROM_FOOT, falls: 20 } as const;

test('a line over an edge goes down the face and keeps its length', () => {
  const lay = layRound([0, 0, 0], 1, (x) => (x > EDGE.out ? -EDGE.falls : 0));
  for (const out of [2, 6, 12, 18]) {
    const [x, y] = laidOn(lay, [out, 0, 0]);
    const wanted = out < EDGE.out ? [out, 0] : [EDGE.out, EDGE.out - out];
    assert.ok(Math.hypot(x - wanted[0]!, y - wanted[1]!) < 0.6, `${out}: ${x.toFixed(2)}, ${y.toFixed(2)}`);
  }
});

test('on level ground a tree stays as it was grown, and high wood never bends', () => {
  const level = layRound([5, 3, 5], 0.7, () => 3);
  const steep = layRound([0, 0, 0], 1, (x) => x * 0.5);
  for (const spot of [[4, 0.3, 7], [-9, 2, 1], [0, 12, 0]] as const) laidOn(level, spot).forEach((metres, axis) => assert.ok(Math.abs(metres - spot[axis]!) < 0.05 + 0.02 * Math.hypot(spot[0], spot[2])));
  assert.deepEqual(laidOn(steep, [6, 20, 3]).map((metres) => Number(metres.toFixed(6))), [6, 20, 3]);
});
