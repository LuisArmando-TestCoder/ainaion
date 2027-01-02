/** @central The worn body as whatever lies on it feels it: round limbs that hold all of the skin that is drawn, moved by the very bones that move the skin. capsulesOf of shapes.ts is thinner than the skin in most places and serves shadows and drag; what must not let the skin through, as clothes, asks here. The rounds are measured from each mesh and stand in flesh-rounds.ts. */
import { DUAL_QUATERNION_FLOATS, type DualQuaternion, transformByDualQuaternion } from '../math/dual-quaternion.ts';
import { add, distanceBetween, dot, mix, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { BodyName } from './bodies.ts';
import { FLESH_ROUNDS } from './flesh-rounds.ts';
import { DRAWN_BONES } from './hand-rig.ts';
import type { Capsule } from './shapes.ts';

export interface FleshRound extends Capsule {
  readonly bone: string;
}

export function shareAlong({ from, to }: Capsule, at: Vec3): number {
  const run = sub(to, from);
  return Math.max(0, Math.min(1, dot(sub(at, from), run) / Math.max(1e-12, dot(run, run))));
}

export function metresFrom(limb: Capsule, at: Vec3): number {
  const { from, to, radiusFrom, radiusTo } = limb;
  const share = shareAlong(limb, at);
  return distanceBetween(at, mix(from, to, share)) - radiusFrom - (radiusTo - radiusFrom) * share;
}

const BONE_AT: ReadonlyMap<string, number> = new Map(DRAWN_BONES.map((bone, index) => [bone, index]));

function boneIn(packed: Float32Array, bone: string): DualQuaternion {
  const k = BONE_AT.get(bone)! * DUAL_QUATERNION_FLOATS;
  return { real: [packed[k]!, packed[k + 1]!, packed[k + 2]!, packed[k + 3]!], dual: [packed[k + 4]!, packed[k + 5]!, packed[k + 6]!, packed[k + 7]!] };
}

export function fleshMoved(rounds: readonly FleshRound[], bones: Float32Array): readonly Capsule[] {
  return rounds.map(({ bone, from, to, radiusFrom, radiusTo }) => {
    const moved = boneIn(bones, bone);
    return { from: transformByDualQuaternion(moved, from), to: transformByDualQuaternion(moved, to), radiusFrom, radiusTo };
  });
}

export interface Ball {
  readonly middle: Vec3;
  readonly reach: number;
}

export interface FleshPart extends Ball {
  readonly bone: string;
  readonly rounds: readonly (Ball & { readonly limb: Capsule })[];
}

const ballRound = (limb: Capsule): Ball => ({ middle: mix(limb.from, limb.to, 0.5), reach: distanceBetween(limb.from, limb.to) / 2 + Math.max(limb.radiusFrom, limb.radiusTo) });

function partOn(bone: string, limbs: readonly Capsule[]): FleshPart {
  const rounds = limbs.map((limb) => ({ limb, ...ballRound(limb) }));
  const middle = scale(rounds.reduce<Vec3>((sum, round) => add(sum, round.middle), [0, 0, 0]), 1 / rounds.length);
  return { bone, middle, reach: Math.max(...rounds.map((round) => distanceBetween(round.middle, middle) + round.reach)), rounds };
}

export const fleshParts = (rounds: readonly FleshRound[]): readonly FleshPart[] => [...new Set(rounds.map(({ bone }) => bone))].map((bone) => partOn(bone, rounds.filter((round) => round.bone === bone)));

export const fleshOf = (name: BodyName, bones: Float32Array): readonly Capsule[] => fleshMoved(FLESH_ROUNDS[name], bones);
