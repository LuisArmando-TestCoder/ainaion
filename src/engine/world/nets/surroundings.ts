/** @central All that a net knows of the place it grows in. The ground tells how deep a spot lies in its walls and how high its floor is, both in metres, and each thing that is to stay clear only tells whether it holds a spot. A net never learns what any of them is, so the same net grows in a gorge, a cave, a hall or a town. */
import { type Box, isIn } from '../density/density.ts';
import type { Spot } from './thread.ts';

export interface Ground {
  readonly intoWall: (x: number, y: number, z: number) => number;
  readonly floorUnder: (x: number, z: number) => number;
}

export interface KeptClear {
  readonly name: string;
  readonly holds: (at: Spot) => boolean;
}

export interface Surroundings {
  readonly ground: Ground;
  readonly keptClear: readonly KeptClear[];
}

export const OPEN_AIR = (): number => -Infinity;

export const isKeptClear = ({ keptClear }: Surroundings, at: Spot): boolean => keptClear.some(({ holds }) => holds(at));

export const clearBall = (name: string, [x, y, z]: Spot, radius: number): KeptClear => ({ name, holds: (at) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < radius });

export const clearPillar = (name: string, [x, z]: readonly [x: number, z: number], radius: number, below = Infinity): KeptClear => ({ name, holds: (at) => at[1] < below && Math.hypot(at[0] - x, at[2] - z) < radius });

export const clearBox = (name: string, { min, max }: Box, margin: number): KeptClear => {
  const wide: Box = { min: [min[0] - margin, min[1] - margin, min[2] - margin], max: [max[0] + margin, max[1] + margin, max[2] + margin] };
  return { name, holds: (at) => isIn(wide, ...at) };
};

export const clearWater = (name: string, level: number, toBank: (x: number, z: number) => number, { aside, over }: { readonly aside: number; readonly over: number }): KeptClear => ({ name, holds: ([x, y, z]) => y < level + over && toBank(x, z) < aside });
