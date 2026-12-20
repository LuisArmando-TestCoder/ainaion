import { GRID_SIDE } from '../world/cube-sphere.ts';
import { PLANET } from '../world/terrain-params.ts';

export const LOD_STRIDES = [1, 2, 4, 8] as const;
export const SKIRT_OFFSET = GRID_SIDE * GRID_SIDE;

export interface LodIndices {
  readonly stride: number;
  readonly indices: Uint32Array;
}

function vertex(i: number, j: number): number {
  return i + j * GRID_SIDE;
}

function surface(stride: number, out: number[]): void {
  for (let j = 0; j < PLANET.chunkQuads; j += stride) {
    for (let i = 0; i < PLANET.chunkQuads; i += stride) {
      const a = vertex(i, j);
      const b = vertex(i + stride, j);
      const c = vertex(i, j + stride);
      const d = vertex(i + stride, j + stride);
      out.push(a, c, b, b, c, d);
    }
  }
}

function skirtSegment(a: number, b: number, out: number[]): void {
  const lowA = a + SKIRT_OFFSET;
  const lowB = b + SKIRT_OFFSET;
  out.push(a, b, lowA, b, lowB, lowA, a, lowA, b, b, lowA, lowB);
}

function skirts(stride: number, out: number[]): void {
  const last = PLANET.chunkQuads;
  for (let k = 0; k < last; k += stride) {
    skirtSegment(vertex(k, 0), vertex(k + stride, 0), out);
    skirtSegment(vertex(k, last), vertex(k + stride, last), out);
    skirtSegment(vertex(0, k), vertex(0, k + stride), out);
    skirtSegment(vertex(last, k), vertex(last, k + stride), out);
  }
}

export function buildLodIndices(): readonly LodIndices[] {
  return LOD_STRIDES.map((stride) => {
    const out: number[] = [];
    surface(stride, out);
    skirts(stride, out);
    return { stride, indices: new Uint32Array(out) };
  });
}
