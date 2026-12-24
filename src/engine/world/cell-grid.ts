/** @central Cuts each side of the cube-sphere into equal squares, so that things scattered one to a square can be found again from any direction by looking at one square only. */
import type { Vec3 } from '../math/vec3.ts';
import { FACES, faceDirection, faceSpotOf, type FaceSpot } from './cube-sphere.ts';

export interface Cell {
  readonly face: number;
  readonly column: number;
  readonly row: number;
}

export interface CellGrid {
  readonly count: number;
  readonly pointIn: (cell: Cell, aside: number, down: number) => Vec3;
  readonly cellOf: (direction: Vec3) => Cell;
  readonly cellAt: (spot: FaceSpot) => Cell;
  readonly indexOf: (cell: Cell) => number;
  readonly indexAt: (spot: FaceSpot) => number;
}

export function createCellGrid(side: number): CellGrid {
  const slotAt = (share: number): number => Math.min(side - 1, Math.max(0, Math.floor(share * side)));
  const cellAt = ({ face, across, along }: FaceSpot): Cell => ({ face, column: slotAt(across), row: slotAt(along) });
  const indexOf = ({ face, column, row }: Cell): number => (face * side + row) * side + column;
  return {
    count: FACES.length * side * side,
    pointIn: ({ face, column, row }, aside, down) => faceDirection(face, ((column + aside) / side) * 2 - 1, ((row + down) / side) * 2 - 1),
    cellAt,
    cellOf: (direction) => cellAt(faceSpotOf(direction)),
    indexOf,
    indexAt: ({ face, across, along }) => (face * side + slotAt(along)) * side + slotAt(across),
  };
}
