/** @central How far each place of a jungle giant gives in the wind. Its trunk and the leader that carries it into the crown stand, and every limb reaches out of them, so the wood of the tree (engine/mappings/swaying) says the rest: limbs give a little, their branches more and the leaves most. What sits under the lowest limb sits on the trunk or on its roots, and stands as still as they do. */
import { createGivingWood, type GivesAlong, laidThrough } from '../../mappings/swaying/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { Limb } from './tree-limbs.ts';
import type { Trunk } from './tree-trunk.ts';

export const GIANT_SWAYS = { rings: 24, underLimbs: 3 } as const;

export interface GiantSways {
  readonly givesAt: (at: Vec3) => number;
  readonly alongOf: (limb: Limb) => GivesAlong;
}

export function giantSways(limbs: readonly Limb[], { spineAt, girthAt }: Pick<Trunk, 'spineAt' | 'girthAt'>, forks: number): GiantSways {
  const wood = createGivingWood();
  const heights = Array.from({ length: GIANT_SWAYS.rings + 1 }, (_, ring) => (ring / GIANT_SWAYS.rings) * forks);
  wood.limb(laidThrough(heights.map(spineAt), heights.map(girthAt)), 'stands');
  const alongs = new Map(limbs.map((limb, index): [Limb, GivesAlong] => {
    const laid = laidThrough(limb.points, limb.girths);
    const gives = wood.limb(laid, index === 0 ? 'stands' : 'reaches');
    const last = laid.rings.length - 1;
    return [limb, (share) => gives(laid.rings[Math.round(share * last)]!.along / laid.metres)];
  }));
  const lowest = Math.min(...limbs.map(({ points }) => points[0]![1])) - GIANT_SWAYS.underLimbs;
  return { givesAt: (at) => (at[1] < lowest ? 0 : wood.near(at)), alongOf: (limb) => alongs.get(limb)! };
}
