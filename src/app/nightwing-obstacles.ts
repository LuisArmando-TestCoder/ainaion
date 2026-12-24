/** @central The large creatures as a flock of butterflies meets them: the solid parts of their bodies, and nothing about where they go. A white giant is only in the way. The risen Wendigo is in the way too, and frightens a flock it comes near. The parts are worked out only for a flock that is close enough to touch them. */
import { GIANT } from '../engine/life/index.ts';
import { type Block, blockOfRod, distanceBetween, type Rod, type Vec3 } from '../engine/math/index.ts';
import type { Giants, Wendigo } from '../engine/physics/index.ts';

export const NIGHTWING_OBSTACLES = { giantWithin: GIANT.height * 1.2, wendigoWithin: 60 } as const;

export interface NightwingObstacles {
  readonly near: (at: Vec3) => readonly Block[];
  readonly scares: () => readonly Vec3[];
}

export function createNightwingObstacles(giants: Giants, wendigo: Wendigo): NightwingObstacles {
  const limbs = (): readonly Rod[] => wendigo.shown()[0]?.capsules ?? [];
  const heart = (): readonly Vec3[] => limbs().slice(0, 1).map(({ from }) => from);
  return {
    near: (at) => [
      ...giants.each.flatMap((giant) => (distanceBetween(giant.middle(), at) < NIGHTWING_OBSTACLES.giantWithin ? giant.skinBlocks() : [])),
      ...(heart().some((from) => distanceBetween(from, at) < NIGHTWING_OBSTACLES.wendigoWithin) ? limbs().map(blockOfRod) : []),
    ],
    scares: heart,
  };
}
