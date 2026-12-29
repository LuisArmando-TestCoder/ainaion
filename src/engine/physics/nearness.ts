/** @central Whether anything stands near enough for the body to answer it. Hands, trunk and the line he walks on all feel for walls with many questions to the ground, and in open land every one of them would be asked for nothing. So one watch goes round him first, a few points of its ring in each step and two more as far ahead as he is about to come, and only where it meets something do the others begin. What it met it remembers for a while, longer than one round takes, so nothing goes on and off. */
import { standingFrame } from '../anim/dodging.ts';
import { LIMB, SIDES, sideSign } from '../body/anatomy.ts';
import type { Restore } from '../math/restore.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { solidIn } from './surface.ts';
import type { Ground, WalkerState } from './walker.ts';

export const NEARNESS = {
  height: 0.95,
  ring: { directions: 8, radii: [0.3, 0.6, 0.9] },
  perStep: 4,
  ahead: { least: 0.5, perSpeed: 0.42 },
  remembers: 0.5,
} as const;

export interface Nearness {
  readonly isNear: (walker: WalkerState, ground: Ground, seconds: number) => boolean;
  readonly keep: () => Restore;
}

const RING = NEARNESS.ring.radii.flatMap((radius) => Array.from({ length: NEARNESS.ring.directions }, (_, index) => {
  const angle = (2 * Math.PI * index) / NEARNESS.ring.directions;
  return { ahead: radius * Math.cos(angle), aside: radius * Math.sin(angle) };
}));

export function createNearness(): Nearness {
  let next = 0;
  let since = Infinity;
  return {
    isNear: (walker, ground, seconds) => {
      const { height, perStep, ahead, remembers } = NEARNESS;
      const { up, right, forward } = standingFrame(walker.position, walker.forward);
      const isSolid = solidIn(ground);
      const at = (forwards: number, aside: number): Vec3 => add(walker.position, add(scale(up, height), add(scale(forward, forwards), scale(right, aside))));
      const isMet = (offset: number): boolean => {
        const { ahead: forwards, aside } = RING[(next + offset) % RING.length]!;
        return isSolid(at(forwards, aside));
      };
      const reach = ahead.least + ahead.perSpeed * Math.max(0, walker.speed);
      const hasMet = SIDES.some((side) => isSolid(at(reach, sideSign(side) * LIMB.shoulderHalfWidth))) || Array.from({ length: perStep }, (_, offset) => offset).some(isMet);
      next = (next + perStep) % RING.length;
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
