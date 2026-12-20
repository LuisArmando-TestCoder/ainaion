import { nearestCell, type HexGrid } from './hex-planet.ts';

export const CUBE_SIZE = 384;

export interface CubeTexel {
  readonly face: number;
  readonly x: number;
  readonly y: number;
}

export function cubeTexel(direction: readonly [number, number, number], size: number): CubeTexel {
  const [x, y, z] = direction;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  let face: number;
  let u: number;
  let v: number;
  if (ax >= ay && ax >= az) {
    face = x > 0 ? 0 : 1;
    u = (x > 0 ? -z : z) / ax;
    v = -y / ax;
  } else if (ay >= az) {
    face = y > 0 ? 2 : 3;
    u = x / ay;
    v = (y > 0 ? z : -z) / ay;
  } else {
    face = z > 0 ? 4 : 5;
    u = (z > 0 ? x : -x) / az;
    v = -y / az;
  }
  const clamp = (value: number): number => Math.min(size - 1, Math.max(0, Math.floor(((value + 1) / 2) * size)));
  return { face, x: clamp(u), y: clamp(v) };
}

function texelDirection(face: number, x: number, y: number, size: number): [number, number, number] {
  const u = ((x + 0.5) / size) * 2 - 1;
  const v = ((y + 0.5) / size) * 2 - 1;
  const raw: [number, number, number][] = [
    [1, -v, -u],
    [-1, -v, u],
    [u, 1, v],
    [u, -1, -v],
    [u, -v, 1],
    [-u, -v, -1],
  ];
  const d = raw[face]!;
  const l = Math.hypot(d[0], d[1], d[2]);
  return [d[0] / l, d[1] / l, d[2] / l];
}

export function buildCellCube(grid: HexGrid, size: number): Uint32Array {
  const cells = new Uint32Array(6 * size * size);
  let hint = 0;
  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < size; y++) {
      const rowHint = hint;
      for (let x = 0; x < size; x++) {
        hint = nearestCell(grid, texelDirection(face, x, y, size), hint);
        cells[(face * size + y) * size + x] = hint;
      }
      hint = nearestCell(grid, texelDirection(face, 0, y + 1 < size ? y + 1 : y, size), rowHint);
    }
  }
  return cells;
}
