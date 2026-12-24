/** @central Cuts each side of the cube-sphere into equal squares, so that things scattered one to a square can be found again from any direction by looking at one square only. */
import { dot, type Vec3 } from '../math/vec3.ts';
import { dominantFace, FACES, faceDirection, unwarp } from './cube-sphere.ts';

export interface Cell {
  readonly face: number;
  readonly column: number;
  readonly row: number;
}

export interface CellGrid {
  readonly count: number;
  readonly pointIn: (cell: Cell, aside: number, down: number) => Vec3;
  readonly cellOf: (direction: Vec3) => Cell;
  readonly indexOf: (cell: Cell) => number;
}

export function createCellGrid(side: number): CellGrid {
  return {
    count: FACES.length * side * side,
    pointIn: ({ face, column, row }, aside, down) => faceDirection(face, ((column + aside) / side) * 2 - 1, ((row + down) / side) * 2 - 1),
    cellOf: (direction) => {
      const face = dominantFace(direction);
      const { normal, right, down } = FACES[face]!;
      const facing = dot(normal, direction);
      const along = (axis: Vec3): number => Math.min(side - 1, Math.max(0, Math.floor((unwarp(dot(axis, direction) / facing) * 0.5 + 0.5) * side)));
      return { face, column: along(right), row: along(down) };
    },
    indexOf: ({ face, column, row }) => (face * side + row) * side + column,
  };
}
