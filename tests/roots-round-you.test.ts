/** @central Whoever comes back in the land of stone roots stands on the ground round them long before the rest is grown, and what is shown ahead is already the true ground there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRootsPatiently, type RootLand, skinRootsPatiently } from '../src/engine/mesh/index.ts';
import { groundRound, plotsOf } from '../src/engine/mesh/roots/root-plots.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { layRootGround } from '../src/engine/world/index.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';

const EYE: Spot = [0, -140, 100];
const TRUE_WITHIN = 40;

function firstLandFrom(eye: Spot): RootLand {
  let first: RootLand | undefined;
  const growing = loadRootsPatiently({ eye: () => eye, show: (land) => (first ??= land) });
  while (!first) growing.next();
  return first;
}

test('the first land shown is the true ground round whoever stands there, and there is ground far beyond', () => {
  const land = firstLandFrom(EYE);
  const [ahead, whole] = [layRootGround(land.skin, land.cells), layRootGround(hurried(skinRootsPatiently(shapeRoots())))];
  const topsAt = (reach: number): readonly (readonly [number | undefined, number | undefined])[] => Array.from({ length: 60 }, (_, index) => {
    const turn = (index / 60) * 2 * Math.PI;
    const [x, z] = [EYE[0] + reach * Math.cos(turn), EYE[2] + reach * Math.sin(turn)];
    return [ahead.topUnder(x, z, EYE[1], 1.75), whole.topUnder(x, z, EYE[1], 1.75)];
  });
  for (const reach of [5, 20, TRUE_WITHIN]) for (const [early, late] of topsAt(reach)) assert.ok(Math.abs(early! - late!) < 0.05, `${reach} m away the ground lies at ${early} and later at ${late}`);
  assert.ok(topsAt(150).every(([early]) => early !== undefined), 'one falls out of the grown part');
});

test('the plots of any box fill it without a gap or an overlap, and those round a spot fill a rectangle', () => {
  const lattice = { anchor: [-10, 0, 7] as Spot, voxel: 0.5 };
  const box = { min: [-25, 0, 7], max: [31, 8, 50] } as const;
  const plots = plotsOf(box, lattice);
  const areaOf = ({ min, max }: { readonly min: Spot; readonly max: Spot }): number => (max[0] - min[0]) * (max[2] - min[2]);
  assert.equal(plots.reduce((sum, plot) => sum + areaOf(plot.box), 0), areaOf(box));
  const region = groundRound([3, 0, 20], 12, lattice);
  assert.ok(region.min[0] <= -9 && region.max[0] >= 15 && region.min[2] <= 8 && region.max[2] >= 32);
});
