/** @central How far the grass of the land of roots grows on into the first cave: whole by the mouth, thinner and shorter with every metre, and gone before the next cave begins. The meadow is sown by it, and whatever is set on a wall asks it whether grass would stand before it. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { CaveShape } from './cave-shape.ts';

export const CAVE_MEADOW = { perSquare: 13, levelFrom: 0.42, thinsFrom: 0.12, goneAt: 0.72, closes: 4, shortest: 0.3, troddenUntil: 8, seed: 47, shades: 63 } as const;

export function turfAt(shape: CaveShape, x: number, z: number): number {
  const column = shape.column(x, z);
  return column?.square === 0 ? 1 - smoothstep(CAVE_MEADOW.thinsFrom, CAVE_MEADOW.goneAt, column.depth) : 0;
}
