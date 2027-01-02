/** @central How a person hangs, whichever of the two bodies it is. `follows` are the parts that come after the weight, shoulders first, then hips, then head. For every metre that the weight moves aside the hips go `under` it, sink by `sags`, the shoulders `roll` and the chest `opens` to the free side, in degrees. `turns` is how far neck, waist, hips and legs turn about the right, up and ahead axes, in radians: nodding, twisting and bending aside. A free arm is a pendulum of `arm` metres that is `nudged` as it lets go and stays `clears` off the surface. */import type { Hinge } from '../turn-chain.ts';

const evenly = (most: number, rate: number): Hinge => ({ least: -most, most, rate, damping: 0.95 });
const between = (least: number, most: number, rate: number): Hinge => ({ least, most, rate, damping: 0.95 });

export const PERSON = {
  turns: [
    [between(-0.5, 0.6, 13), between(-0.4, 0.55, 9), between(-0.25, 0.4, 6.5), evenly(0.08, 5)],
    [evenly(1.1, 13), evenly(0.7, 8.5), evenly(0.55, 6), evenly(0.35, 4.5)],
    [evenly(0.45, 13), evenly(0.35, 9), evenly(0.2, 6.5), evenly(0.06, 5)],
  ],
  hangs: {
    follows: { shoulders: { rate: 7, damping: 0.8 }, hips: { rate: 6, damping: 0.55 }, head: { rate: 5, damping: 0.6 } },
    under: 0.62,
    sags: 0.12,
    rolls: 55,
    opens: 75,
    headRolls: 40,
    arm: { metres: 0.45, damping: 0.16 },
    nudged: { out: 1.7, aside: 0.8 },
    clears: 0.14,
    letsGoAt: 0.55,
    letsGoPerSecond: 1,
  },
} as const;
