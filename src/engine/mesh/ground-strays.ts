/** @central How far the ground of one tile strays from its true shape when corners are skipped, for every stride of LOD_STRIDES, in metres. A tile may be drawn coarsely wherever that stray is too small to be seen, so plains are cheap from close by, while a ridge or a river bed keeps all its corners. The heights come row by row, with one row and one column more on every side than the tile has corners. */
import { LOD_STRIDES } from './chunk-indices.ts';

function strayOfSquare(heights: Float32Array, side: number, corner: number, stride: number): number {
  const a = heights[corner]!;
  const b = heights[corner + stride]!;
  const c = heights[corner + stride * side]!;
  const d = heights[corner + stride * side + stride]!;
  let most = 0;
  for (let along = 0; along <= stride; along++) {
    for (let across = 0; across <= stride; across++) {
      const [u, v] = [across / stride, along / stride];
      const drawn = u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
      most = Math.max(most, Math.abs(heights[corner + along * side + across]! - drawn));
    }
  }
  return most;
}

function strayOnStride(heights: Float32Array, side: number, stride: number): number {
  const quads = side - 3;
  let most = 0;
  for (let along = 0; along < quads; along += stride) {
    for (let across = 0; across < quads; across += stride) most = Math.max(most, strayOfSquare(heights, side, (along + 1) * side + across + 1, stride));
  }
  return most;
}

export function groundStrays(heights: Float32Array): readonly number[] {
  const side = Math.sqrt(heights.length);
  return LOD_STRIDES.map((stride) => (stride === 1 ? 0 : strayOnStride(heights, side, stride)));
}
