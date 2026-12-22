import { cross, normalize, sub, type Vec3 } from '../math/vec3.ts';

export const CAPE = {
  columns: 15,
  rows: 22,
  rowsGatherNearBody: 1.35,
  length: 1.04,
  collarWidth: 0.38,
  hemWidth: 0.9,
  thickness: 0.016,
  collarLift: 0.1,
  collarBack: 0.07,
  collarDrape: 0.07,
  arealDensity: 0.35,
} as const;

export const CAPE_POINTS = CAPE.columns * CAPE.rows;
export const CAPE_VERTEX_FLOATS = 8;
export const CAPE_INDEX_COUNT = (CAPE.columns - 1) * (CAPE.rows - 1) * 6;

export const capePoint = (column: number, row: number): number => row * CAPE.columns + column;
export const acrossOf = (column: number): number => column / (CAPE.columns - 1);
export const downOf = (row: number): number => (row / (CAPE.rows - 1)) ** CAPE.rowsGatherNearBody;

export function capeWidthAt(down: number): number {
  return CAPE.collarWidth + (CAPE.hemWidth - CAPE.collarWidth) * down;
}

export function capeIndices(): Uint16Array {
  const indices = new Uint16Array(CAPE_INDEX_COUNT);
  let next = 0;
  for (let row = 0; row < CAPE.rows - 1; row++) {
    for (let column = 0; column < CAPE.columns - 1; column++) {
      const corner = capePoint(column, row);
      indices.set([corner, corner + CAPE.columns, corner + 1, corner + 1, corner + CAPE.columns, corner + CAPE.columns + 1], next);
      next += 6;
    }
  }
  return indices;
}

const pointAt = (positions: Float32Array, index: number): Vec3 => [positions[index * 3]!, positions[index * 3 + 1]!, positions[index * 3 + 2]!];

export function capeNormalAt(positions: Float32Array, column: number, row: number): Vec3 {
  const left = pointAt(positions, capePoint(Math.max(0, column - 1), row));
  const right = pointAt(positions, capePoint(Math.min(CAPE.columns - 1, column + 1), row));
  const above = pointAt(positions, capePoint(column, Math.max(0, row - 1)));
  const below = pointAt(positions, capePoint(column, Math.min(CAPE.rows - 1, row + 1)));
  return normalize(cross(sub(right, left), sub(below, above)));
}

export function packCape(positions: Float32Array, out: Float32Array): Float32Array {
  for (let row = 0; row < CAPE.rows; row++) {
    for (let column = 0; column < CAPE.columns; column++) {
      const index = capePoint(column, row);
      const normal = capeNormalAt(positions, column, row);
      out.set([positions[index * 3]!, positions[index * 3 + 1]!, positions[index * 3 + 2]!, normal[0], normal[1], normal[2], acrossOf(column), downOf(row)], index * CAPE_VERTEX_FLOATS);
    }
  }
  return out;
}
