import { cubeSphereOf, faceSpotOf, type Direction, type FaceSpot } from './cube-sphere.ts';
import { heightOf, type PlanetPlan } from './planet-recipe.ts';

export interface HeightGrid {
  readonly heightAt: (direction: Direction, spot?: FaceSpot) => number;
  readonly evaluations: () => number;
}

const UNKNOWN = Number.NaN;

export function createHeightGrid({ recipe, seed }: PlanetPlan): HeightGrid {
  const { shape } = recipe;
  const { chunkCount, gridDirection, heightSide, heightsPerChunk } = cubeSphereOf(shape);
  const surfaceHeight = heightOf(recipe);
  const chunks: (Float32Array | undefined)[] = new Array(chunkCount);
  let evaluations = 0;
  const stored = (chunk: number, i: number, j: number): number => {
    const heights = (chunks[chunk] ??= new Float32Array(heightsPerChunk).fill(UNKNOWN));
    const slot = (j + 1) * heightSide + (i + 1);
    if (Number.isNaN(heights[slot])) {
      const d = gridDirection(chunk, i, j);
      heights[slot] = surfaceHeight(d[0] * shape.radius, d[1] * shape.radius, d[2] * shape.radius, seed);
      evaluations++;
    }
    return heights[slot]!;
  };
  return {
    heightAt: (direction, { face, across, along } = faceSpotOf(direction)) => {
      const cells = shape.chunksPerFace;
      const u = Math.min(Math.max(across * cells, 0), cells - 1e-4);
      const v = Math.min(Math.max(along * cells, 0), cells - 1e-4);
      const chunk = face * cells * cells + Math.floor(v) * cells + Math.floor(u);
      const gi = (u - Math.floor(u)) * shape.chunkQuads;
      const gj = (v - Math.floor(v)) * shape.chunkQuads;
      const i = Math.floor(gi);
      const j = Math.floor(gj);
      const fi = gi - i;
      const fj = gj - j;
      const [topLeft, bottomLeft] = [stored(chunk, i, j), stored(chunk, i, j + 1)];
      const top = topLeft + (stored(chunk, i + 1, j) - topLeft) * fi;
      const bottom = bottomLeft + (stored(chunk, i + 1, j + 1) - bottomLeft) * fi;
      return top + (bottom - top) * fj;
    },
    evaluations: () => evaluations,
  };
}
