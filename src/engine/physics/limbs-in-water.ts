/** @central How the being's feet and hands meet the water, read from the drawn body itself. For each limb it tells how deep it is, how fast it moves, and whether it broke the surface on its way in or out during this step. The sound of wading and swimming is made from this and nothing else. */
import { LIMB, type BodyPose, type Joint } from '../body/anatomy.ts';
import { distanceBetween, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { Waters } from './noises.ts';

export const WET_LIMBS = ['ankleL', 'ankleR', 'handL', 'handR'] as const satisfies readonly Joint[];
export type WetLimb = (typeof WET_LIMBS)[number];

export interface LimbInWater {
  readonly limb: WetLimb;
  readonly position: Vec3;
  readonly under: number;
  readonly waterDepth: number;
  readonly speed: number;
  readonly crossing: 'in' | 'out' | null;
}

const FASTEST_LIMB = 14;

function lowestOf(pose: BodyPose, limb: WetLimb): number {
  if (limb === 'handL' || limb === 'handR') return length(pose[limb]);
  return Math.min(length(pose[limb]) - LIMB.ankleHeight, length(pose[limb === 'ankleL' ? 'toeL' : 'toeR']));
}

export function limbsInWater(before: BodyPose, now: BodyPose, seconds: number, waters: Waters): readonly LimbInWater[] {
  return WET_LIMBS.map((limb) => {
    const direction = normalize(now[limb]);
    const waterDepth = Math.max(0, waters.waterRadius - waters.ground.under(direction).radius);
    const under = (pose: BodyPose): number => (waterDepth > 0 ? waters.waterRadius - lowestOf(pose, limb) : -1);
    const [was, is] = [under(before), under(now)];
    const crossing = was <= 0 && is > 0 ? 'in' : was > 0 && is <= 0 ? 'out' : null;
    const speed = Math.min(FASTEST_LIMB, distanceBetween(before[limb], now[limb]) / seconds);
    return { limb, position: scale(direction, Math.max(length(now[limb]), waters.waterRadius)), under: Math.max(0, is), waterDepth, speed, crossing };
  });
}
