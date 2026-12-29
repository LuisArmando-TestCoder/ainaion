/** @central The lattice of one of the two labyrinths that a gyroid parts all space into. They wind through each other everywhere and never meet, and three limbs, all of one length, leave every knot of each. It is measured in cells, so whoever grows something on it gives it its size. */
import type { Spot } from './thread.ts';

export const GYROID_KNOTS: readonly Spot[] = ([[1, 1, 1], [3, 7, 5], [7, 5, 3], [5, 3, 7]] as const).flatMap(([x, y, z]) => [0, 4].map((shift): Spot => [((x + shift) % 8) / 8, ((y + shift) % 8) / 8, ((z + shift) % 8) / 8]));
export const LIMB_SHARE = Math.SQRT2 / 4;

export interface Limb {
  readonly from: number;
  readonly to: number;
}

export interface Lattice {
  readonly knots: readonly Spot[];
  readonly limbs: readonly Limb[];
}

export function gyroidLattice(cells: readonly [Spot, Spot]): Lattice {
  const [low, high] = cells;
  const knots: Spot[] = [];
  for (let k = low[2]; k < high[2]; k++) for (let j = low[1]; j < high[1]; j++) for (let i = low[0]; i < high[0]; i++) {
    for (const [x, y, z] of GYROID_KNOTS) knots.push([i + x, j + y, k + z]);
  }
  const eighths = (knot: Spot): string => knot.map((share) => Math.round(share * 8)).join();
  const places = new Map(knots.map((knot, index) => [eighths(knot), index]));
  const limbs = knots.flatMap((knot, from): Limb[] => {
    const beside: Limb[] = [];
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) for (const one of [-0.25, 0.25]) for (const other of [-0.25, 0.25]) {
      const there: [number, number, number] = [...knot];
      there[a] += one;
      there[b] += other;
      const to = places.get(eighths(there));
      if (to !== undefined && to > from) beside.push({ from, to });
    }
    return beside;
  });
  return { knots, limbs };
}
