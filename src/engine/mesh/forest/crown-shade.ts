/** @central How open to the sky each spot of a crown is. Leaves are dropped into a small grid as weight, and the weight sinks downward and a little sideways, so the heart and the underside of a dense crown go dark while its rim and top stay bright. */
import type { Vec3 } from '../../math/vec3.ts';

export const CROWN_SHADE = { cells: 30, margin: 0.6, sinks: 0.82, straightDown: 0.44, darkens: 0.95, darkest: 0.16 } as const;

export type Openness = (at: Vec3) => number;

export function crownShade(leaves: readonly { readonly at: Vec3; readonly weight: number }[]): Openness {
  const { cells, margin, sinks, straightDown, darkens, darkest } = CROWN_SHADE;
  const edge = (axis: number, pick: (...values: number[]) => number): number => leaves.reduce((best, { at }) => pick(best, at[axis]!), leaves[0]?.at[axis] ?? 0);
  const low = [0, 1, 2].map((axis) => edge(axis, Math.min) - margin);
  const cell = Math.max(...[0, 1, 2].map((axis) => edge(axis, Math.max) + margin - low[axis]!)) / cells;
  const place = (at: Vec3, axis: number): number => Math.min(cells - 2, Math.max(1, Math.floor((at[axis]! - low[axis]!) / cell)));
  const slot = (x: number, y: number, z: number): number => x + cells * (z + cells * y);
  const held = new Float32Array(cells ** 3);
  for (const { at, weight } of leaves) held[slot(place(at, 0), place(at, 1), place(at, 2))]! += weight / (cell * cell);
  const beside = (1 - straightDown) / 4;
  for (let y = cells - 2; y >= 0; y--) {
    for (let z = 1; z < cells - 1; z++) {
      for (let x = 1; x < cells - 1; x++) {
        const above = held[slot(x, y + 1, z)]! * straightDown + beside * (held[slot(x - 1, y + 1, z)]! + held[slot(x + 1, y + 1, z)]! + held[slot(x, y + 1, z - 1)]! + held[slot(x, y + 1, z + 1)]!);
        held[slot(x, y, z)]! += sinks * above;
      }
    }
  }
  return (at) => {
    if (at[1] < low[1]!) return openThrough(held[slot(place(at, 0), 1, place(at, 2))]!);
    return openThrough(held[slot(place(at, 0), Math.min(cells - 1, place(at, 1) + 1), place(at, 2))]!);
  };
  function openThrough(weight: number): number {
    return darkest + (1 - darkest) * Math.exp(-weight * darkens);
  }
}
