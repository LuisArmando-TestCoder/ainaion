/** @central The limbs of one body kept apart by their own distance fields. Each limb is the round shape of shapes.ts, and `roomFor` says which way a joint has to give, and by how many metres, for the other limbs to be as far from it as they should. It grows from nothing as they come near and never jumps from one limb to the next, because every limb near by has its say. */
import { add, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { BodyPose, Joint } from './anatomy.ts';
import { metresFrom, shareAlong } from './flesh.ts';
import { BODY_SHAPES, capsulesOf } from './shapes.ts';

export const LIMBS_APART = { metres: 0.06, soft: 0.015 } as const;

const softly = (short: number): number => LIMBS_APART.soft * Math.log1p(Math.exp(short / LIMBS_APART.soft));
const isOwn = (own: readonly Joint[], index: number): boolean => own.includes(BODY_SHAPES[index]!.from) || own.includes(BODY_SHAPES[index]!.to);

export function gapsTo(pose: BodyPose, joint: Joint, radius: number, own: readonly Joint[]): readonly { readonly gap: number; readonly away: Vec3 }[] {
  const at = pose[joint];
  return capsulesOf(pose)
    .filter((_, index) => !isOwn(own, index))
    .map((limb) => ({ gap: metresFrom(limb, at) - radius, away: normalize(sub(at, mix(limb.from, limb.to, shareAlong(limb, at)))) }));
}

export function roomFor(pose: BodyPose, joint: Joint, radius: number, own: readonly Joint[]): Vec3 {
  return gapsTo(pose, joint, radius, own).reduce<Vec3>((sum, { gap, away }) => add(sum, scale(away, softly(LIMBS_APART.metres - gap))), [0, 0, 0]);
}
