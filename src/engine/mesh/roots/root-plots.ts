/** @central How the stone of a land is cut into plots that can be grown one by one, nearest first. A plot is a full column of cubes, so whoever stands on a grown plot has every storey under and over them. All plots of a lattice are cut along the same lines, whatever box they come from, so the plots round a spot always fill a rectangle: `groundRound`. */
import type { Box } from '../../world/density/density.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { STONE_LATTICE } from './stone-lattice.ts';

export const ROOT_PLOTS = { cubes: 2 } as const;

export interface PlotLattice {
  readonly anchor: Spot;
  readonly voxel: number;
}

export interface StonePlot {
  readonly box: Box;
  readonly voxel: number;
}

const FLAT_AXES = [0, 2] as const;

const pitchOf = (voxel: number): number => ROOT_PLOTS.cubes * STONE_LATTICE.cells * voxel;

function cutAlong(from: number, to: number, anchor: number, pitch: number): readonly (readonly [from: number, to: number])[] {
  const first = Math.floor((from - anchor) / pitch);
  const count = Math.ceil((to - anchor) / pitch) - first;
  return Array.from({ length: count }, (_, index) => [Math.max(from, anchor + (first + index) * pitch), Math.min(to, anchor + (first + index + 1) * pitch)] as const);
}

export function plotsOf({ min, max }: Box, { anchor, voxel }: PlotLattice): readonly StonePlot[] {
  const pitch = pitchOf(voxel);
  return cutAlong(min[2], max[2], anchor[2], pitch).flatMap(([near, away]) =>
    cutAlong(min[0], max[0], anchor[0], pitch).map(([left, right]) => ({ voxel, box: { min: [left, min[1], near], max: [right, max[1], away] } })));
}

export function groundRound([x, , z]: Spot, reach: number, { anchor, voxel }: PlotLattice): Box {
  const pitch = pitchOf(voxel);
  const down = (metres: number, axis: number): number => anchor[axis]! + Math.floor((metres - reach - anchor[axis]!) / pitch) * pitch;
  const up = (metres: number, axis: number): number => anchor[axis]! + Math.ceil((metres + reach - anchor[axis]!) / pitch) * pitch;
  return { min: [down(x, 0), -Infinity, down(z, 2)], max: [up(x, 0), Infinity, up(z, 2)] };
}

export const isUnderRegion = ({ min, max }: Box, region: Box): boolean => FLAT_AXES.every((axis) => min[axis] < region.max[axis] && max[axis] > region.min[axis]);

export const metresToPlot = ({ min, max }: Box, spot: Spot): number => Math.hypot(...FLAT_AXES.map((axis) => Math.max(min[axis] - spot[axis], 0, spot[axis] - max[axis])));
