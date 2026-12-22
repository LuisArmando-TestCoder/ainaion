import { cross, normalize, sub, type Vec3 } from '../math/vec3.ts';

export const CAPE = {
  columns: 24,
  rows: 18,
  rowsGatherNearBody: 1.2,
  length: 0.9,
  waistAcross: 0.2,
  waistDeep: 0.185,
  waistShare: 0.75,
  hemRadius: 0.34,
  thickness: 0.016,
  arealDensity: 0.35,
} as const;

const WRAP = 2 * Math.PI;

export const COAT_WAIST_LENGTH = WRAP * Math.sqrt((CAPE.waistAcross ** 2 + CAPE.waistDeep ** 2) / 2);
export const COAT_HEM_LENGTH = WRAP * CAPE.hemRadius;

export function angleAround(across: number): number {
  return across * WRAP;
}

export const CAPE_POINTS = CAPE.columns * CAPE.rows;
export const CAPE_VERTEX_FLOATS = 8;
const DRAWN_COLUMNS = CAPE.columns + 1;
export const CAPE_VERTICES = DRAWN_COLUMNS * CAPE.rows;
const drawnVertex = (column: number, row: number): number => row * DRAWN_COLUMNS + column;
export const capePointOfVertex = (vertex: number): number => capePoint(columnAround(vertex % DRAWN_COLUMNS), Math.floor(vertex / DRAWN_COLUMNS));
export const CAPE_INDEX_COUNT = CAPE.columns * (CAPE.rows - 1) * 6;

export const capePoint = (column: number, row: number): number => row * CAPE.columns + column;
export const acrossOf = (column: number): number => column / CAPE.columns;
export const columnAround = (column: number): number => (column + CAPE.columns) % CAPE.columns;
export const downOf = (row: number): number => (row / (CAPE.rows - 1)) ** CAPE.rowsGatherNearBody;

export function capeWidthAt(down: number): number {
  return COAT_WAIST_LENGTH + (COAT_HEM_LENGTH - COAT_WAIST_LENGTH) * down;
}

export function capeIndices(): Uint16Array {
  const indices = new Uint16Array(CAPE_INDEX_COUNT);
  let next = 0;
  for (let row = 0; row < CAPE.rows - 1; row++) {
    for (let column = 0; column < CAPE.columns; column++) {
      const corner = drawnVertex(column, row);
      indices.set([corner, corner + DRAWN_COLUMNS, corner + 1, corner + 1, corner + DRAWN_COLUMNS, corner + DRAWN_COLUMNS + 1], next);
      next += 6;
    }
  }
  return indices;
}

const pointAt = (positions: Float32Array, index: number): Vec3 => [positions[index * 3]!, positions[index * 3 + 1]!, positions[index * 3 + 2]!];

export function capeNormalAt(positions: Float32Array, column: number, row: number): Vec3 {
  const left = pointAt(positions, capePoint(columnAround(column - 1), row));
  const right = pointAt(positions, capePoint(columnAround(column + 1), row));
  const above = pointAt(positions, capePoint(column, Math.max(0, row - 1)));
  const below = pointAt(positions, capePoint(column, Math.min(CAPE.rows - 1, row + 1)));
  return normalize(cross(sub(right, left), sub(below, above)));
}

export function packCape(positions: Float32Array, out: Float32Array): Float32Array {
  for (let row = 0; row < CAPE.rows; row++) {
    for (let column = 0; column < DRAWN_COLUMNS; column++) {
      const index = capePoint(columnAround(column), row);
      const normal = capeNormalAt(positions, columnAround(column), row);
      out.set([positions[index * 3]!, positions[index * 3 + 1]!, positions[index * 3 + 2]!, normal[0], normal[1], normal[2], acrossOf(column), downOf(row)], drawnVertex(column, row) * CAPE_VERTEX_FLOATS);
    }
  }
  return out;
}
