/** @central Boxes, the one shape a burrow is cut in. A burrow has a space of its own: ahead goes into the rock, up is up, and aside runs along its face, all in metres from the sill of its entrance. */
import type { Vec3 } from '../../math/vec3.ts';

export type BurrowSpot = Vec3;
export type Reach = readonly [from: number, to: number];

export interface Block {
  readonly low: BurrowSpot;
  readonly high: BurrowSpot;
}

const MET = 1e-6;
const AXES = [0, 1, 2] as const;

export const block = (ahead: Reach, up: Reach, aside: Reach): Block => ({ low: [ahead[0], up[0], aside[0]], high: [ahead[1], up[1], aside[1]] });
export const inBlock = ({ low, high }: Block, spot: BurrowSpot, more = 0): boolean => spot.every((metres, axis) => metres >= low[axis]! - more && metres <= high[axis]! + more);
export const doMeet = (one: Block, other: Block): boolean => AXES.every((axis) => one.low[axis] < other.high[axis] - MET && other.low[axis] < one.high[axis] - MET);
export const around = (at: number, wide: number): Reach => [at - wide / 2, at + wide / 2];
export const middleOf = ({ low, high }: Block, axis: 0 | 1 | 2): number => (low[axis] + high[axis]) / 2;
export const grown = ({ low, high }: Block, by: number): Block => block([low[0] - by, high[0] + by], [low[1] - by, high[1] + by], [low[2] - by, high[2] + by]);

export interface Ball {
  readonly centre: BurrowSpot;
  readonly radius: number;
}

export const boundsOf = (blocks: readonly Block[]): Block => ({
  low: AXES.map((axis) => Math.min(...blocks.map((each) => each.low[axis]))) as unknown as BurrowSpot,
  high: AXES.map((axis) => Math.max(...blocks.map((each) => each.high[axis]))) as unknown as BurrowSpot,
});

export function ballRound(blocks: readonly Block[]): Ball {
  const whole = boundsOf(blocks);
  const centre = AXES.map((axis) => middleOf(whole, axis)) as unknown as BurrowSpot;
  const farthest = ({ low: near, high: far }: Block): number => Math.hypot(...AXES.map((axis) => Math.max(centre[axis] - near[axis], far[axis] - centre[axis])));
  return { centre, radius: Math.max(...blocks.map(farthest)) };
}
