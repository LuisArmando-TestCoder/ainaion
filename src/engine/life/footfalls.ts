import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { Creature } from './creature.ts';

const LONGEST_STEP = 1;

export function footfallsBetween(before: readonly Creature[], after: readonly Creature[]): Vec3[] {
  return after.flatMap((creature, index) => {
    const earlier = before[index]?.body.legs;
    if (!earlier) return [];
    return creature.body.legs.flatMap((leg, legIndex) => {
      const was = earlier[legIndex];
      const landed = was !== undefined && !was.gripping && leg.gripping && distanceBetween(was.foot, leg.foot) < LONGEST_STEP;
      return landed ? [leg.foot] : [];
    });
  });
}
