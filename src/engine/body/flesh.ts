/** @central The worn body as whatever lies on it feels it: round limbs that hold all of the skin that is drawn, moved by the very bones that move the skin. capsulesOf of shapes.ts is thinner than the skin in most places and serves shadows and drag; what must not let the skin through, as clothes, asks here. The rounds are measured from each mesh and stand in flesh-rounds.ts. */
import { DUAL_QUATERNION_FLOATS, type DualQuaternion, transformByDualQuaternion } from '../math/dual-quaternion.ts';
import { distanceBetween, dot, mix, sub, type Vec3 } from '../math/vec3.ts';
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

function boneIn(packed: Float32Array, bone: string): DualQuaternion {
  const k = DRAWN_BONES.indexOf(bone) * DUAL_QUATERNION_FLOATS;
  return { real: [packed[k]!, packed[k + 1]!, packed[k + 2]!, packed[k + 3]!], dual: [packed[k + 4]!, packed[k + 5]!, packed[k + 6]!, packed[k + 7]!] };
}

export function fleshMoved(rounds: readonly FleshRound[], bones: Float32Array): readonly Capsule[] {
  return rounds.map(({ bone, from, to, radiusFrom, radiusTo }) => {
    const moved = boneIn(bones, bone);
    return { from: transformByDualQuaternion(moved, from), to: transformByDualQuaternion(moved, to), radiusFrom, radiusTo };
  });
}

export const fleshOf = (name: BodyName, bones: Float32Array): readonly Capsule[] => fleshMoved(FLESH_ROUNDS[name], bones);
