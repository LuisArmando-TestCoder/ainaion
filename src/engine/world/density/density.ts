/** @central The one language in which the world is shaped: a density is above zero in rock and below in air, about a metre for every metre, over the spots of its own land. Rock is joined, carved and handed over from one shape to another only with the words below, so every shape of the world fits every other. */
import { smoothMax, smoothMin } from '../noise.ts';

export type Density = (x: number, y: number, z: number) => number;
export type Corner = readonly [x: number, y: number, z: number];

export interface Box {
  readonly min: Corner;
  readonly max: Corner;
}

export const joined = (one: number, other: number, soft: number): number => smoothMax(one, other, soft);

export const carved = (rock: number, air: number, soft: number): number => smoothMin(rock, -air, soft);

export const handedOver = (from: number, to: number, share: number): number => from + (to - from) * share;

export const isIn = ({ min, max }: Box, x: number, y: number, z: number): boolean => x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > min[2] && z < max[2];

export const doMeet = (one: Box, other: Box): boolean => [0, 1, 2].every((axis) => one.min[axis]! < other.max[axis]! && other.min[axis]! < one.max[axis]!);

export function gently(share: number): number {
  const s = Math.max(0, Math.min(1, share));
  return s * s * s * (s * (s * 6 - 15) + 10);
}

export const shareIn = ({ min, max }: Box, rim: number, x: number, y: number, z: number): number =>
  gently(Math.min(x - min[0], max[0] - x) / rim) * gently(Math.min(y - min[1], max[1] - y) / rim) * gently(Math.min(z - min[2], max[2] - z) / rim);
