/** @central The net of the rift, before any stone is shaped. These tests hold that every thread is joined to a path or to another thread, that the giant ones are nowhere too steep to walk, that no thread hangs in the way of whoever walks a path, that the loose ends have made a net of the tree, and that it grows the same every time. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MYCELIUM, planRoots, type Root } from '../src/engine/world/index.ts';

const { roots, way, climb } = planRoots();
const of = (...kinds: readonly string[]): readonly Root[] => roots.filter(({ kind }) => kinds.includes(kind));
const strands = of('strand');
const hyphae = of('hypha');
const paths = of('way', 'winding');

const metresTo = ([x, y, z]: readonly [number, number, number], others: readonly Root[]): number =>
  others.reduce((least, { points }) => points.reduce((sofar, { at }) => Math.min(sofar, Math.hypot(at[0] - x, at[1] - y, at[2] - z)), least), Infinity);

test('every thread sets out from a path or from another thread', () => {
  assert.ok(strands.length > 60 && hyphae.length > 500, `${strands.length} strands, ${hyphae.length} hyphae`);
  for (const thread of strands) assert.ok(metresTo(thread.points[0]!.at, [...paths, ...strands.filter((other) => other !== thread)]) < 6);
  for (const thread of hyphae) assert.ok(metresTo(thread.points[0]!.at, [...paths, ...strands, ...hyphae.filter((other) => other !== thread)]) < 6);
});

test('a giant filament is nowhere steeper than one can walk', () => {
  const { steepest } = MYCELIUM.strands;
  for (const { points } of strands) {
    const [first, last] = [points[0]!.at, points.at(-1)!.at];
    const long = points.slice(1).reduce((sum, { at }, index) => sum + Math.hypot(at[0] - points[index]!.at[0], at[2] - points[index]!.at[2]), 0);
    assert.ok(Math.abs(last[1] - first[1]) <= steepest * long + 3, `${Math.abs(last[1] - first[1]).toFixed(1)} m in ${long.toFixed(1)} m`);
  }
});

test('no thread hangs before the head of whoever walks an old path', () => {
  const tall = 2.2;
  for (const { points } of [...strands, ...hyphae]) for (const { at, girth } of points.slice(2, -2)) {
    for (const { points: walked, lawn } of [way, climb]) for (const step of walked) {
      const over = at[1] - girth - step.at[1] - step.girth * (lawn ?? 0);
      assert.ok(over < 0 || over > tall || Math.hypot(at[0] - step.at[0], at[2] - step.at[2]) > 2, `${at.map((metres) => metres.toFixed())}`);
    }
  }
});

test('loose ends have fused, so there is more than one way round', () => {
  const ends = [...strands, ...hyphae].filter((thread) => metresTo(thread.points.at(-1)!.at, [...strands, ...hyphae].filter((other) => other !== thread)) < 1);
  assert.ok(ends.length > 200, `${ends.length} threads end on another`);
});

test('the net grows the same every time', () => {
  assert.deepEqual(planRoots().roots, roots);
});
