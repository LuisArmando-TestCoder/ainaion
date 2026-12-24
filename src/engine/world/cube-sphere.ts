import { PLANET } from './terrain-params.ts';

export type Direction = readonly [number, number, number];

export interface FaceBasis {
  readonly normal: Direction;
  readonly right: Direction;
  readonly down: Direction;
}

export const FACES: readonly FaceBasis[] = [
  { normal: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  { normal: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  { normal: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  { normal: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  { normal: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  { normal: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
];

export const CHUNK_COUNT = FACES.length * PLANET.chunksPerFace * PLANET.chunksPerFace;
export const GRID_SIDE = PLANET.chunkQuads + 1;
export const HEIGHT_SIDE = GRID_SIDE + 2;
export const HEIGHTS_PER_CHUNK = HEIGHT_SIDE * HEIGHT_SIDE;

const QUARTER_TURN = Math.PI / 4;

export function warp(s: number): number {
  return Math.tan(s * QUARTER_TURN);
}

export function unwarp(t: number): number {
  return Math.atan(t) / QUARTER_TURN;
}

export function faceDirection(face: number, s: number, t: number): Direction {
  const { normal, right, down } = FACES[face]!;
  const a = warp(s);
  const b = warp(t);
  const x = normal[0] + right[0] * a + down[0] * b;
  const y = normal[1] + right[1] * a + down[1] * b;
  const z = normal[2] + right[2] * a + down[2] * b;
  const length = Math.sqrt(x * x + y * y + z * z);
  return [x / length, y / length, z / length];
}

export interface ChunkAddress {
  readonly face: number;
  readonly column: number;
  readonly row: number;
}

export function chunkAddress(chunk: number): ChunkAddress {
  const perFace = PLANET.chunksPerFace * PLANET.chunksPerFace;
  const face = Math.floor(chunk / perFace);
  const local = chunk - face * perFace;
  return { face, column: local % PLANET.chunksPerFace, row: Math.floor(local / PLANET.chunksPerFace) };
}

export function gridCoordinate(cell: number, quad: number): number {
  return ((cell + quad / PLANET.chunkQuads) / PLANET.chunksPerFace) * 2 - 1;
}

export function gridDirection(chunk: number, i: number, j: number): Direction {
  const { face, column, row } = chunkAddress(chunk);
  return faceDirection(face, gridCoordinate(column, i), gridCoordinate(row, j));
}

export function chunkCenter(chunk: number): Direction {
  return gridDirection(chunk, PLANET.chunkQuads / 2, PLANET.chunkQuads / 2);
}

export function chunkAngularRadius(chunk: number): number {
  const center = chunkCenter(chunk);
  const corner = gridDirection(chunk, 0, 0);
  return Math.acos(Math.min(1, center[0] * corner[0] + center[1] * corner[1] + center[2] * corner[2]));
}

export function meanQuadWidth(): number {
  return (Math.PI / 2 / (PLANET.chunksPerFace * PLANET.chunkQuads)) * PLANET.radius;
}

export function dominantFace(direction: Direction): number {
  const [x, y, z] = direction;
  const [acrossX, acrossY, acrossZ] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  if (acrossX >= acrossY && acrossX >= acrossZ) return x >= 0 ? 0 : 1;
  if (acrossY >= acrossZ) return y >= 0 ? 2 : 3;
  return z >= 0 ? 4 : 5;
}

export interface FaceSpot {
  readonly face: number;
  readonly across: number;
  readonly along: number;
}

export function faceSpotOf(direction: Direction): FaceSpot {
  const face = dominantFace(direction);
  const { normal, right, down } = FACES[face]!;
  const [x, y, z] = direction;
  const facing = normal[0] * x + normal[1] * y + normal[2] * z;
  return {
    face,
    across: unwarp((right[0] * x + right[1] * y + right[2] * z) / facing) * 0.5 + 0.5,
    along: unwarp((down[0] * x + down[1] * y + down[2] * z) / facing) * 0.5 + 0.5,
  };
}
