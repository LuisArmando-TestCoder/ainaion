/** @central Joins the corners of a grid that is worked out in the shader. A stride above one skips corners, so a far shape uses the same corners as the near one and costs a fraction of it. */
export interface Grid {
  readonly along: number;
  readonly across: number;
}

export function stridedGridIndices({ along, across }: Grid, strideAlong = 1, strideAcross = 1): Uint32Array<ArrayBuffer> {
  const corner = (row: number, column: number): number => row * (across + 1) + column;
  const indices: number[] = [];
  for (let row = 0; row < along; row += strideAlong) {
    for (let column = 0; column < across; column += strideAcross) {
      const [below, beside] = [row + strideAlong, column + strideAcross];
      indices.push(corner(row, column), corner(below, column), corner(row, beside), corner(row, beside), corner(below, column), corner(below, beside));
    }
  }
  return new Uint32Array(indices);
}
