/** @central Holds that no crack opens in the stone of the rift between its whole and its afar version: wherever two neighbouring tiles are not both whole, the afar version lies under both of them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOT_LOAD } from '../src/engine/mesh/roots/root-load.ts';
import { stoneDrawnFrom } from '../src/engine/mesh/roots/whole-or-afar.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { ROOT_STONE } from '../src/engine/world/roots/root-shape.ts';

const { tile } = ROOT_LOAD;
const { min, max } = ROOT_STONE.bounds;
const EYES: readonly Spot[] = [[0, 430, -120], [0, 260, -60], [120, 230, 40], [0, 60, 100], [-190, 175, 200], [300, 169, 300]];

const middles = (axis: 0 | 1 | 2): readonly number[] => {
  const first = Math.floor(min[axis] / tile);
  return Array.from({ length: Math.ceil(max[axis] / tile) - first }, (_, index) => (first + index + 0.5) * tile);
};

const NEXT: readonly Spot[] = [[tile, 0, 0], [0, tile, 0], [0, 0, tile]];

for (const eye of EYES) {
  test(`no crack opens between whole and afar stone for eyes at ${eye.join()}`, () => {
    const { isWhole, isAfar } = stoneDrawnFrom(eye);
    const isWell = (one: Spot, other: Spot): boolean => (isWhole(one) && isWhole(other)) || (isAfar(one) && isAfar(other));
    const cracks = middles(0).flatMap((x) => middles(1).flatMap((y) => middles(2).flatMap((z) => NEXT.filter(([dx, dy, dz]) => !isWell([x, y, z], [x + dx, y + dy, z + dz])).map((step) => `${[x, y, z].join()} to +${step.join()}`))));
    assert.deepEqual(cracks.slice(0, 5), []);
  });
}
