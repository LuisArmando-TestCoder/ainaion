export const LOD_STRIDES = [1, 2, 4, 8] as const;

export interface LodIndices {
  readonly stride: number;
  readonly indices: Uint32Array;
}

export function buildLodIndices(quads: number): readonly LodIndices[] {
  const side = quads + 1;
  const skirtOffset = side * side;
  const vertex = (i: number, j: number): number => i + j * side;

  const surface = (stride: number, out: number[]): void => {
    for (let j = 0; j < quads; j += stride) {
      for (let i = 0; i < quads; i += stride) {
        const a = vertex(i, j);
        const b = vertex(i + stride, j);
        const c = vertex(i, j + stride);
        const d = vertex(i + stride, j + stride);
        out.push(a, c, b, b, c, d);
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
    return { stride, indices: new Uint32Array(out) };
  });
}
