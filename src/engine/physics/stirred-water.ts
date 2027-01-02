/** @central What a body does to still water while it gets out of it or back in. Every limb that crosses the surface stirs it as hard as it moves, and the water that a soaked body carries runs off it in drops, fast at first and then ever slower. Each stir is a ring, a sound and, where it is strong, a splash. */
import type { BodyPose } from '../body/anatomy.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { distanceBetween, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { Nozzle } from './thrust.ts';

export const STIRRED_WATER = {
  limbs: ['ankleL', 'ankleR', 'kneeL', 'kneeR', 'wristL', 'wristR', 'pelvis', 'chest'],
  fullAt: 4.5,
  least: 0.12,
  throws: { limbs: ['ankleL', 'ankleR', 'wristL', 'wristR'], within: 0.3, share: 0.35 },
  runsOff: { from: ['handL', 'handR', 'pelvis', 'kneeL', 'kneeR', 'toeL', 'toeR'], lasts: 6, every: [0.07, 0.7], strength: 0.22 },
} as const;

export const LIMB_IN_WATER: Nozzle = { at: [0, 0, 0], wide: 0.04 };

export interface Stir {
  readonly kind: 'crossing' | 'drop';
  readonly at: Vec3;
  readonly strength: number;
}

const onto = (at: Vec3, level: number): Vec3 => scale(normalize(at), level);

export function crossings(before: BodyPose, after: BodyPose, level: number, seconds: number): readonly Stir[] {
  return STIRRED_WATER.limbs.flatMap((joint): Stir[] => {
    const isCrossed = (length(before[joint]) < level) !== (length(after[joint]) < level);
    const strength = smoothstep(0, STIRRED_WATER.fullAt, distanceBetween(before[joint], after[joint]) / seconds);
    return isCrossed && strength > STIRRED_WATER.least ? [{ kind: 'crossing', at: onto(after[joint], level), strength }] : [];
  });
}

const dropsBy = (soakedFor: number): number => {
  const { lasts, every } = STIRRED_WATER.runsOff;
  const share = Math.min(1, soakedFor / lasts);
  return (lasts / (every[1] - every[0])) * Math.log(1 + ((every[1] - every[0]) * share) / every[0]);
};

export function runningOff(body: BodyPose, level: number, soakedFor: number, seconds: number): readonly Stir[] {
  const { from, lasts, strength } = STIRRED_WATER.runsOff;
  const [fallen, falls] = [Math.floor(dropsBy(soakedFor)), Math.floor(dropsBy(soakedFor + seconds))];
  return Array.from({ length: falls - fallen }, (_, nth): Stir => ({ kind: 'drop', at: onto(body[from[(fallen + nth) % from.length]!], level), strength: strength * (1 - 0.6 * Math.min(1, soakedFor / lasts)) }));
}
