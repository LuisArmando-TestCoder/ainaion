/** @central The triangles of one square of ground for every stride of LOD_STRIDES, with the skirts that close the seams between squares. They run in bands of QUADS_ACROSS_BAND quads, not in whole rows, so a graphics card still remembers the corners of the row above when it draws the next one and moves each corner about once. */
export const LOD_STRIDES = [1, 2, 4, 8] as const;
const QUADS_ACROSS_BAND = 6;

export interface LodIndices {
  readonly stride: number;
  readonly indices: Uint16Array<ArrayBuffer>;
}

export function buildLodIndices(quads: number): readonly LodIndices[] {
  const side = quads + 1;
  const skirtOffset = side * side;
  const vertex = (i: number, j: number): number => i + j * side;

  const surface = (stride: number, out: number[]): void => {
    const band = QUADS_ACROSS_BAND * stride;
    for (let from = 0; from < quads; from += band) {
      for (let j = 0; j < quads; j += stride) {
        for (let i = from; i < Math.min(from + band, quads); i += stride) {
          const a = vertex(i, j);
          const b = vertex(i + stride, j);
          const c = vertex(i, j + stride);
          const d = vertex(i + stride, j + stride);
          out.push(a, c, b, b, c, d);
        }
      }
    }
  };

  const skirtSegment = (a: number, b: number, out: number[]): void => {
    const lowA = a + skirtOffset;
    const lowB = b + skirtOffset;
    out.push(a, b, lowA, b, lowB, lowA, a, lowA, b, b, lowA, lowB);
  };

  const skirts = (stride: number, out: number[]): void => {
    for (let k = 0; k < quads; k += stride) {
      skirtSegment(vertex(k, 0), vertex(k + stride, 0), out);
      skirtSegment(vertex(k, quads), vertex(k + stride, quads), out);
      skirtSegment(vertex(0, k), vertex(0, k + stride), out);
      skirtSegment(vertex(quads, k), vertex(quads, k + stride), out);
    }
  };

  return LOD_STRIDES.map((stride) => {
    const out: number[] = [];
    surface(stride, out);
    skirts(stride, out);
    return { stride, indices: new Uint16Array(out) };
  });
}
