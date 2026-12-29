/** @central Whether anything stands near enough for the body to answer it. Hands, trunk and the line he walks on all feel for walls with many questions to the ground, and in open land every one of them would be asked for nothing. So one watch goes round him first, a few points of its ring in each step and two more as far ahead as he is about to come, and only where it meets something do the others begin. What it met it remembers for a while, longer than one round takes, so nothing goes on and off. */
import { standingFrame } from '../anim/dodging.ts';
import { type Build, FIGURE, SIDES, sideSign } from '../body/anatomy.ts';
import type { Loosened } from '../math/loosened.ts';
import type { Restore } from '../math/restore.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { solidIn } from './surface.ts';
import type { Ground, WalkerState } from './walker.ts';

export const NEARNESS = {
  height: 0.8,
  ring: { directions: 8, radii: [0.3, 0.4, 0.5, 0.6, 0.75, 0.9] },
  perStep: 6,
  ahead: { least: 0.5, perSpeed: 0.42 },
  remembers: 0.5,
} as const;

export type NearnessMeasures = Loosened<typeof NEARNESS>;

export interface Nearness {
  readonly isNear: (walker: WalkerState, ground: Ground, seconds: number) => boolean;
  readonly keep: () => Restore;
}

const ringOf = ({ ring: { radii, directions } }: NearnessMeasures): readonly { readonly ahead: number; readonly aside: number }[] => radii.flatMap((radius) => Array.from({ length: directions }, (_, index) => {
  const angle = (2 * Math.PI * index) / directions;
  return { ahead: radius * Math.cos(angle), aside: radius * Math.sin(angle) };
}));

export function createNearness(measures: NearnessMeasures = NEARNESS, { limb: { shoulderHalfWidth } }: Build = FIGURE): Nearness {
  const { height, perStep, ahead, remembers } = measures;
  const ring = ringOf(measures);
  let next = 0;
  let since = Infinity;
  return {
    isNear: (walker, ground, seconds) => {
      const { up, right, forward } = standingFrame(walker.position, walker.forward);
      const isSolid = solidIn(ground);
      const at = (forwards: number, aside: number): Vec3 => add(walker.position, add(scale(up, height), add(scale(forward, forwards), scale(right, aside))));
      const isMet = (offset: number): boolean => {
        const { ahead: forwards, aside } = ring[(next + offset) % ring.length]!;
        return isSolid(at(forwards, aside));
      };
      const reach = ahead.least + ahead.perSpeed * Math.max(0, walker.speed);
      const hasMet = SIDES.some((side) => isSolid(at(reach, sideSign(side) * shoulderHalfWidth))) || Array.from({ length: perStep }, (_, offset) => offset).some(isMet);
      next = (next + perStep) % ring.length;
      since = hasMet ? 0 : since + seconds;
      return since < remembers;
    },
    keep: () => {
      const kept = { next, since };
      return () => {
        ({ next, since } = kept);
      };
    },
  };
}
