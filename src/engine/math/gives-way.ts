/** @central How far a rough surface may give way at a spot, from 0 where it must keep its measure to 1 where it is free. Whoever has something there says how far away it is and over which metres the surface comes free of it. */
import { smoothstep } from './smoothstep.ts';
import { distanceBetween, type Vec3 } from './vec3.ts';

export interface KeepsMeasure {
  readonly metresTo: (spot: Vec3) => number;
  readonly within: readonly [still: number, free: number];
}

export const givesWay = (things: readonly KeepsMeasure[]) => (spot: Vec3): number => {
  let share = 1;
  for (const { metresTo, within } of things) {
    share *= smoothstep(...within, metresTo(spot));
    if (share === 0) return 0;
  }
  return share;
};

export function metresToNearest(places: readonly Vec3[], cell: number): (spot: Vec3) => number {
  const cellOf = (spot: Vec3): Vec3 => spot.map((metres) => Math.floor(metres / cell)) as unknown as Vec3;
  const cells = new Map<string, Vec3[]>();
  for (const place of places) {
    const key = cellOf(place).join();
    cells.set(key, [...(cells.get(key) ?? []), place]);
  }
  return (spot) => {
    const [i, j, k] = cellOf(spot);
    let least = Infinity;
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++) {
      for (const place of cells.get(`${a},${b},${c}`) ?? []) least = Math.min(least, distanceBetween(spot, place));
    }
    return least;
  };
}
