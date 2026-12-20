import { CHUNK_COUNT, FACES, gridDirection, HEIGHT_SIDE, HEIGHTS_PER_CHUNK, type Direction } from './cube-sphere.ts';
import { surfaceHeight } from './terrain.ts';
import { PLANET } from './terrain-params.ts';

export interface HeightGrid {
  readonly heightAt: (direction: Direction) => number;
  readonly evaluations: () => number;
}

const QUARTER_TURN = Math.PI / 4;
const UNKNOWN = Number.NaN;

export function dominantFace(direction: Direction): number {
  let face = 0;
  let best = -2;
  FACES.forEach(({ normal }, index) => {
    const facing = direction[0] * normal[0] + direction[1] * normal[1] + direction[2] * normal[2];
    if (facing > best) {
      best = facing;
      face = index;
    }
  });
  return face;
}

export function createHeightGrid(seed: number): HeightGrid {
  const chunks: (Float32Array | undefined)[] = new Array(CHUNK_COUNT);
  let evaluations = 0;
  const stored = (chunk: number, i: number, j: number): number => {
    const heights = (chunks[chunk] ??= new Float32Array(HEIGHTS_PER_CHUNK).fill(UNKNOWN));
    const slot = (j + 1) * HEIGHT_SIDE + (i + 1);
    if (Number.isNaN(heights[slot])) {
      const d = gridDirection(chunk, i, j);
      heights[slot] = surfaceHeight(d[0] * PLANET.radius, d[1] * PLANET.radius, d[2] * PLANET.radius, seed);
      evaluations++;
    }
    return heights[slot]!;
  };
  return {
    heightAt: (direction) => {
      const face = dominantFace(direction);
      const { normal, right, down } = FACES[face]!;
      const best = direction[0] * normal[0] + direction[1] * normal[1] + direction[2] * normal[2];
      const along = (axis: Direction): number => Math.atan((direction[0] * axis[0] + direction[1] * axis[1] + direction[2] * axis[2]) / best) / QUARTER_TURN;
      const cells = PLANET.chunksPerFace;
      const u = Math.min(Math.max((along(right) * 0.5 + 0.5) * cells, 0), cells - 1e-4);
      const v = Math.min(Math.max((along(down) * 0.5 + 0.5) * cells, 0), cells - 1e-4);
      const chunk = face * cells * cells + Math.floor(v) * cells + Math.floor(u);
      const gi = (u - Math.floor(u)) * PLANET.chunkQuads;
      const gj = (v - Math.floor(v)) * PLANET.chunkQuads;
      const i = Math.floor(gi);
      const j = Math.floor(gj);
      const fi = gi - i;
      const fj = gj - j;
      const top = stored(chunk, i, j) + (stored(chunk, i + 1, j) - stored(chunk, i, j)) * fi;
      const bottom = stored(chunk, i, j + 1) + (stored(chunk, i + 1, j + 1) - stored(chunk, i, j + 1)) * fi;
      return top + (bottom - top) * fj;
    },
    evaluations: () => evaluations,
  };
}
