/** @central A room of living rock, hewn out from within. `hewnFaces` lays a grid over a flat rectangle of the wall and lets each place sink back into the rock by a pull that is told for every spot in space, so that two walls that share a corner bend that corner alike and never part. `hewnDeep` is the shape of the rock: round bosses with clefts between them. Nothing ever comes forward of the flat wall, so what stands before it stays clear of it. */
import { gradientNoise3 } from '../../math/noise.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { SweptCorner } from './swept.ts';

export const HEWN = { every: 0.27, deep: 0.17, bosses: [{ metres: 1.3, share: 0.62 }, { metres: 0.56, share: 0.38 }], round: 2.8, probe: 0.05 } as const;

export interface HewnWall {
  readonly corners: readonly [Vec3, Vec3, Vec3, Vec3];
  readonly normal: Vec3;
  readonly pullAt: (spot: Vec3) => Vec3;
}

type Axis = 0 | 1 | 2;
const AXES = [0, 1, 2] as const;

export const hewnDeep = ([x, y, z]: Vec3): number => HEWN.deep * HEWN.bosses.reduce((sum, { metres, share }, nth) => sum + share * (1 - Math.min(1, Math.abs(gradientNoise3(x / metres, y / metres, z / metres, 41 + nth)) * HEWN.round)), 0);

const linesIn = (from: number, to: number): readonly number[] => {
  const [first, last] = [Math.floor(from / HEWN.every) + 1, Math.ceil(to / HEWN.every) - 1];
  return [from, ...Array.from({ length: Math.max(0, last - first + 1) }, (_, nth) => (first + nth) * HEWN.every), to];
};

const moved = (spot: Vec3, axis: Axis, by: number): Vec3 => spot.map((each, nth) => (nth === axis ? each + by : each)) as unknown as Vec3;

export function hewnFaces({ corners, normal, pullAt }: HewnWall, lay: (corners: readonly SweptCorner[]) => void): void {
  const [low, , high] = corners;
  const [u, v] = AXES.filter((axis) => Math.abs(normal[axis]) < 0.5) as [Axis, Axis];
  const hewn = (spot: Vec3): Vec3 => add(spot, pullAt(spot));
  const cornerAt = (one: number, other: number): SweptCorner => {
    const spot = AXES.map((axis) => (axis === u ? one : axis === v ? other : low[axis])) as unknown as Vec3;
    const along = (axis: Axis): Vec3 => sub(hewn(moved(spot, axis, HEWN.probe)), hewn(moved(spot, axis, -HEWN.probe)));
    const facing = normalize(cross(along(u), along(v)));
    return { at: hewn(spot), normal: scale(facing, Math.sign(dot(facing, normal))) };
  };
  const grid = linesIn(low[u], high[u]).map((one) => linesIn(low[v], high[v]).map((other) => cornerAt(one, other)));
  grid.slice(1).forEach((row, nth) => row.slice(1).forEach((corner, over) => lay([grid[nth]![over]!, row[over]!, corner, grid[nth]![over + 1]!])));
}
