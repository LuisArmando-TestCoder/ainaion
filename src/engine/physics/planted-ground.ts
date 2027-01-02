/** @central Any ground with trees planted on it whose bark is felt as it is drawn. Hands and the board feel the wood itself. Whoever asks the ground only for a height finds a trunk as a post and a root as a step. Whoever walks there is given `underfoot`: the ground without the trees, and what can be stood on from where they stand. */
import type { Footing } from '../mappings/collision/index.ts';
import type { Vec3 } from '../math/vec3.ts';
import type { FreeAt, Ground } from './walker.ts';

export interface PlantedTrees extends Footing {
  readonly isUnder: (direction: Vec3) => boolean;
  readonly postAt: (direction: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly freeAt: FreeAt;
}

const BARE = { isPost: () => false, holds: () => false };

export function withPlantedTrees(land: Ground, { isUnder, postAt, holds, freeAt, topOver }: PlantedTrees): Ground {
  const { under, beneathTrees = under, wood = BARE } = land;
  return {
    ...land,
    under: (direction) => ({ radius: Math.max(under(direction).radius, postAt(direction)) }),
    beneathTrees,
    wood: { ...wood, isPost: (direction) => wood.isPost(direction) || isUnder(direction), holds: (point) => wood.holds(point) || holds(point) },
    freeAt: (point, within) => freeAt(point, Math.min(within, land.freeAt?.(point, within) ?? within)),
    underfoot: { beneath: under, topOver },
  };
}
