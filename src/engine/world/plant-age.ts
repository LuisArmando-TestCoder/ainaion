/** @central How old a plant is and what its age makes of it. Age comes from a slow noise over the land, so old groves and young ones lie side by side, and a little from the plant itself. A plant shoots up first and widens later, so the young are slender, thinly leaved and ask for little room, while the old are broad and dense and keep the others farther away. Any biome can use it: an element with a `habit` in placement-rules.ts grows by its age, and its room follows its own crown. */
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from './noise.ts';

export type Span = readonly [young: number, old: number];

export interface Habit {
  readonly tall: Span;
  readonly wide: Span;
  readonly full: Span;
}

export interface Stature {
  readonly tall: number;
  readonly wide: number;
  readonly full: number;
}

export const PLANT_AGE = { grove: 44, groveSalt: 440, noiseSpans: [-0.42, 0.42], byItself: 0.4, shootsUp: 0.65, widensLater: 1.35 } as const;

export const GROWN_UP: Stature = { tall: 1, wide: 1, full: 1 };

export const TREE_HABIT: Habit = { tall: [0.34, 1.18], wide: [0.2, 1.22], full: [0.42, 1] };

export function ageAt([x, y, z]: Vec3, own: number, seed: number): number {
  const { grove, groveSalt, noiseSpans, byItself } = PLANT_AGE;
  const ofGrove = smoothstep(...noiseSpans, gradientNoise3(x / grove, y / grove, z / grove, seed + groveSalt));
  return ofGrove * (1 - byItself) + own * byItself;
}

const within = ([young, old]: Span, share: number): number => young + (old - young) * share;

export const statureAt = ({ tall, wide, full }: Habit, age: number): Stature => ({
  tall: within(tall, age ** PLANT_AGE.shootsUp),
  wide: within(wide, age ** PLANT_AGE.widensLater),
  full: within(full, age),
});
