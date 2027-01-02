/** @central The cells of a ground, cut finer where somebody is. A cell of the whole land holds every triangle of all its storeys, which is a hundred and more where rock was made by hand, and only a few of them lie over one spot. So the cells that are asked about are cut into small squares the first time, and the rest of the land stays as coarse as it was laid. Whatever is listed for a spot is listed in the same order as before, so every answer stays the same. */
import type { GroundCells, RootSkin } from './root-ground.ts';

export const CLOSER_CELLS = { across: 8, kept: 512, worthFrom: 24 } as const;

interface CutCell {
  readonly starts: Uint32Array;
  readonly listed: Uint32Array;
}

export type TrianglesOver = (x: number, z: number) => Uint32Array;

const NONE = new Uint32Array();

export function closerCells({ corners, triangles }: RootSkin, { left, near, wide, long, starts, listed }: GroundCells, cell: number): TrianglesOver {
  const { across, kept, worthFrom } = CLOSER_CELLS;
  const cuts = new Map<number, CutCell>();
  const squareOf = (share: number): number => Math.max(0, Math.min(across - 1, Math.floor(share * across)));
  const cutUp = (column: number, row: number): CutCell => {
    const held = listed.subarray(starts[row * wide + column]!, starts[row * wide + column + 1]!);
    const squaresAlong = (triangle: number, axis: 0 | 2, from: number, place: number): readonly [number, number] => {
      const [a, b, c] = [corners[triangles[triangle]! * 3 + axis]!, corners[triangles[triangle + 1]! * 3 + axis]!, corners[triangles[triangle + 2]! * 3 + axis]!];
      return [squareOf((Math.min(a, b, c) - from) / cell - place), squareOf((Math.max(a, b, c) - from) / cell - place)];
    };
    const inSquares: number[][] = Array.from({ length: across * across }, () => []);
    held.forEach((triangle) => {
      const [i0, i1] = squaresAlong(triangle, 0, left, column);
      const [k0, k1] = squaresAlong(triangle, 2, near, row);
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) inSquares[k * across + i]!.push(triangle);
    });
    const begins = new Uint32Array(across * across + 1);
    inSquares.forEach(({ length }, square) => (begins[square + 1] = begins[square]! + length));
    return { starts: begins, listed: Uint32Array.from(inSquares.flat()) };
  };
  const cutAt = (column: number, row: number): CutCell => {
    const key = row * wide + column;
    const known = cuts.get(key);
    if (known) return known;
    if (cuts.size >= kept) cuts.clear();
    const cut = cutUp(column, row);
    cuts.set(key, cut);
    return cut;
  };
  return (x, z) => {
    const [u, v] = [(x - left) / cell, (z - near) / cell];
    const [column, row] = [Math.floor(u), Math.floor(v)];
    if (!(column >= 0 && row >= 0 && column < wide && row < long)) return NONE;
    const [from, until] = [starts[row * wide + column]!, starts[row * wide + column + 1]!];
    if (until - from < worthFrom) return listed.subarray(from, until);
    const cut = cutAt(column, row);
    const square = squareOf(v - row) * across + squareOf(u - column);
    return cut.listed.subarray(cut.starts[square]!, cut.starts[square + 1]!);
  };
}
