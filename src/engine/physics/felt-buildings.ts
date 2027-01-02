/** @central A ground with buildings on it that are felt as they are drawn. Whoever walks keeps the distance the plan asks for, from walls, posts and rails as high as they stand. Limbs are told only how high the bare floor is where such a thing stands, and meet the thing itself. */
import type { Vec3 } from '../math/vec3.ts';
import type { Ground } from './walker.ts';

export interface FeltBuildings {
  readonly isFelt: () => boolean;
  readonly topAt: (direction: Vec3) => number;
  readonly floorAt: (direction: Vec3) => number;
}

export function withFeltBuildings(land: Ground, { isFelt, topAt, floorAt }: FeltBuildings): Ground {
  const { under, beneathTrees = under, wood } = land;
  const floorBelow = (direction: Vec3): number | undefined => {
    if (!isFelt()) return undefined;
    const top = topAt(direction);
    if (top === -Infinity) return undefined;
    const floor = floorAt(direction);
    return top > floor ? floor : undefined;
  };
  return {
    ...land,
    beneathTrees: (direction) => {
      const radius = floorBelow(direction);
      return radius === undefined ? beneathTrees(direction) : { radius };
    },
    wood: { ...wood, holds: wood?.holds ?? (() => false), isPost: (direction) => floorBelow(direction) !== undefined || (wood?.isPost(direction) ?? false) },
  };
}
