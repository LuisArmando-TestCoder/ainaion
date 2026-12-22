/** @central The exact grid walk (Amanatides and Woo): `walkCells` visits every cell a segment passes through, in order, with the shares of the segment where it enters and leaves each one, so nothing thinner than a sample step can be skipped. */
import type { Vec3 } from '../math/vec3.ts';

export type VoxelCell = readonly [x: number, y: number, z: number];
export type CellVisitor = (cell: VoxelCell, enters: number, leaves: number) => boolean;

const AXES = [0, 1, 2] as const;
const NEVER = Infinity;

export function voxelCellOf(point: Vec3, size: number): VoxelCell {
  return [Math.floor(point[0] / size), Math.floor(point[1] / size), Math.floor(point[2] / size)];
}

export function walkCells(from: Vec3, to: Vec3, size: number, stopsAt: CellVisitor): boolean {
  const cell = [...voxelCellOf(from, size)] as [number, number, number];
  const last = voxelCellOf(to, size);
  const stride = AXES.map((axis) => Math.sign(to[axis] - from[axis]));
  const perCell = AXES.map((axis) => (stride[axis] === 0 ? NEVER : size / Math.abs(to[axis] - from[axis])));
  const nextWall = AXES.map((axis) => (stride[axis] === 0 ? NEVER : ((cell[axis] + (stride[axis]! > 0 ? 1 : 0)) * size - from[axis]) / (to[axis] - from[axis])));
  const cellsCrossed = AXES.reduce<number>((sum, axis) => sum + Math.abs(last[axis] - cell[axis]!), 0);
  let enters = 0;
  for (let crossed = 0; crossed <= cellsCrossed; crossed++) {
    const axis = nextWall[0]! <= nextWall[1]! ? (nextWall[0]! <= nextWall[2]! ? 0 : 2) : nextWall[1]! <= nextWall[2]! ? 1 : 2;
    const leaves = Math.min(1, nextWall[axis]!);
    if (stopsAt(cell, enters, leaves)) return true;
    cell[axis]! += stride[axis]!;
    nextWall[axis]! += perCell[axis]!;
    enters = leaves;
  }
  return false;
}
