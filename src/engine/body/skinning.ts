import { blendDualQuaternions, DUAL_QUATERNION_FLOATS, dualQuaternionFromRigid, rotateByQuaternion, transformByDualQuaternion, type DualQuaternion } from '../math/dual-quaternion.ts';
import { add, cross, dot, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { LIMB, PARENT, sideSign, type BodyPose, type Joint, type Side } from './anatomy.ts';
import { FIGURE_BONES, FIGURE_REST } from './figure-rig.ts';
import { frameOf, orthogonalTo, type FrameName } from './frames.ts';
import { DRAWN_BONES, HAND_SIDES } from './hand-rig.ts';
import { EASY_HANDS, fingersOf, palmOf, turnedBy as apply, type HandPose, type HandsPose, type Rigid } from './hands.ts';
import { armTwist } from './arm-joints.ts';
import { withShoulderGirdle } from './shoulder-girdle.ts';
import { solveTwoBone } from './two-bone.ts';

const PELVIS_BONES: ReadonlySet<Joint> = new Set(['belly', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR']);
const PARALLEL = 0.8;

type Basis = readonly [Vec3, Vec3, Vec3];

function parentOf(child: Joint): Joint {
  return PARENT[child]!;
}

function frameFor(child: Joint): FrameName {
  return PELVIS_BONES.has(child) ? 'pelvis' : 'chest';
}

function referenceAxis(pose: BodyPose, child: Joint, useUp: boolean): Vec3 {
  const frame = frameOf(pose, frameFor(child));
  return useUp ? frame.up : frame.right;
}

const USES_UP: ReadonlyMap<Joint, boolean> = new Map(
  FIGURE_BONES.map((child) => {
    const along = normalize(sub(FIGURE_REST[child], FIGURE_REST[parentOf(child)]));
    return [child, Math.abs(dot(along, frameOf(FIGURE_REST, frameFor(child)).right)) > PARALLEL];
  }),
);

export const HEAD_TURN_SHARE: Readonly<Partial<Record<Joint, number>>> = { neck: 0.4, head: 1 };
export const CHEST_SWELL_SHARE: Readonly<Partial<Record<Joint, number>>> = { chest: 1, neck: 0.7 };
const SWELL_LIFT = 0.3;

const CARRIES_ITS_PARENTS_TWIST: ReadonlySet<Joint> = new Set(['elbowL', 'wristL', 'handL', 'elbowR', 'wristR', 'handR']);
const STRAIGHT_ON = 1e-6;

function swungWith(from: Vec3, to: Vec3, carried: Vec3): Vec3 {
  const hinge = cross(from, to);
  const sine = Math.hypot(...hinge);
  if (sine < STRAIGHT_ON) return carried;
  return rotateAround(carried, scale(hinge, 1 / sine), Math.atan2(sine, dot(from, to)));
}

function limbBasis(pose: BodyPose, child: Joint, frames: BodyPose): Basis {
  const [parentAlong, parentSide] = boneBasis(pose, parentOf(child), 0, frames);
  const along = normalize(sub(pose[child], pose[parentOf(child)]));
  const side = normalize(orthogonalTo(swungWith(parentAlong, along, parentSide), along));
  return [along, side, cross(along, side)];
}

function boneBasis(pose: BodyPose, child: Joint, headTurn = 0, frames: BodyPose = pose): Basis {
  if (CARRIES_ITS_PARENTS_TWIST.has(child)) return limbBasis(pose, child, frames);
  const along = normalize(sub(pose[child], pose[parentOf(child)]));
  const reference = normalize(orthogonalTo(referenceAxis(frames, child, USES_UP.get(child)!), along));
  const side = rotateAround(reference, along, headTurn * (HEAD_TURN_SHARE[child] ?? 0));
  return [along, side, cross(along, side)];
}

function rotationBetween(rest: Basis, current: Basis): number[] {
  const m: number[] = [];
  for (let column = 0; column < 3; column++) {
    for (let row = 0; row < 3; row++) {
      m.push(current[0][row]! * rest[0][column]! + current[1][row]! * rest[1][column]! + current[2][row]! * rest[2][column]!);
    }
  }
  return m;
}

const REST_BASES = new Map(FIGURE_BONES.map((child) => [child, boneBasis(FIGURE_REST, child)]));

export type BoneTransform = Rigid;

function withHeldHands(drawn: BodyPose, posed: BodyPose, hands: HandsPose): BodyPose {
  const kept = HAND_SIDES.filter((side) => hands[side].held > 0).flatMap((side) => {
    const [shoulder, elbow, wrist] = [drawn[`shoulder${side}`], drawn[`elbow${side}`], drawn[`wrist${side}`]];
    const goal = mix(wrist, posed[`wrist${side}`], hands[side].held);
    const arm = solveTwoBone(shoulder, goal, LIMB.upperArm, LIMB.forearm, sub(elbow, shoulder));
    return [[`elbow${side}`, arm.middle], [`wrist${side}`, arm.end], [`hand${side}`, add(arm.end, sub(posed[`hand${side}`], posed[`wrist${side}`]))]] as const;
  });
  return kept.length === 0 ? drawn : ({ ...drawn, ...Object.fromEntries(kept) } as BodyPose);
}

function rolled(basis: Basis, angle: number): Basis {
  const side = rotateAround(basis[1], basis[0], angle);
  return [basis[0], side, cross(basis[0], side)];
}

export const ARM_ROLL = { forearmTakes: 1.75 } as const;

function rollsOf(pose: BodyPose, side: Side, resting: Vec3, { palm, held }: HandPose): { readonly upper: number; readonly hand: number } {
  if (held <= 0) return { upper: 0, hand: 0 };
  const hand = held * sideSign(side) * (armTwist(pose, side, palm) - armTwist(pose, side, resting));
  return { upper: Math.sign(hand) * Math.max(0, Math.abs(hand) - ARM_ROLL.forearmTakes), hand };
}

export function palmDrawn(posed: BodyPose, side: Side): Vec3 {
  const hand: Joint = `hand${side}`;
  return palmOf(rotationBetween(REST_BASES.get(hand)!, boneBasis(posed, hand)));
}

export function boneTransforms(posed: BodyPose, headTurn = 0, chestSwell = 0, hands: HandsPose = EASY_HANDS): BoneTransform[] {
  const chest = frameOf(posed, 'chest');
  const pose = withHeldHands(withShoulderGirdle(posed), posed, hands);
  const swelling = add(scale(chest.forward, chestSwell), scale(chest.up, chestSwell * SWELL_LIFT));
  const placedAs = (child: Joint, basis: Basis): BoneTransform => {
    const rotation = rotationBetween(REST_BASES.get(child)!, basis);
    const placed = sub(pose[parentOf(child)], apply(rotation, FIGURE_REST[parentOf(child)]));
    return { rotation, translation: add(placed, scale(swelling, CHEST_SWELL_SHARE[child] ?? 0)) };
  };
  const body = FIGURE_BONES.map((child) => placedAs(child, boneBasis(pose, child, headTurn, posed)));
  const drawnHands = HAND_SIDES.flatMap((side) => {
    const [hand, forearm] = [`hand${side}`, `wrist${side}`] as const;
    const basis = boneBasis(pose, hand, 0, posed);
    const rolls = rollsOf(pose, side, palmOf(rotationBetween(REST_BASES.get(hand)!, basis)), hands[side]);
    const drawn = placedAs(hand, rolled(basis, rolls.hand));
    body[FIGURE_BONES.indexOf(hand)] = drawn;
    if (rolls.upper !== 0) for (const bone of [`elbow${side}`, forearm] as const) body[FIGURE_BONES.indexOf(bone)] = placedAs(bone, rolled(boneBasis(pose, bone, 0, posed), rolls.upper));
    return [placedAs(forearm, rolled(boneBasis(pose, forearm, 0, posed), rolls.hand)), ...fingersOf(drawn, hands[side].shape, side)];
  });
  return [...body, ...drawnHands];
}

export function boneDualQuaternions(pose: BodyPose, headTurn = 0, chestSwell = 0, hands: HandsPose = EASY_HANDS, target: Float32Array = new Float32Array(DRAWN_BONES.length * DUAL_QUATERNION_FLOATS)): Float32Array {
  boneTransforms(pose, headTurn, chestSwell, hands).forEach(({ rotation, translation }, index) => {
    const { real, dual } = dualQuaternionFromRigid(rotation, translation);
    target.set([...real, ...dual], index * DUAL_QUATERNION_FLOATS);
  });
  return target;
}

function dualQuaternionAt(packed: Float32Array, bone: number): DualQuaternion {
  const at = bone * DUAL_QUATERNION_FLOATS;
  return { real: [packed[at]!, packed[at + 1]!, packed[at + 2]!, packed[at + 3]!], dual: [packed[at + 4]!, packed[at + 5]!, packed[at + 6]!, packed[at + 7]!] };
}

export interface Influence {
  readonly bones: ArrayLike<number>;
  readonly weights: ArrayLike<number>;
}

export function skinnedFrame(packed: Float32Array, influence: Influence): DualQuaternion {
  const parts = Array.from({ length: influence.bones.length }, (_, k) => dualQuaternionAt(packed, influence.bones[k]!));
  return blendDualQuaternions(parts, Array.from(influence.weights));
}

export const DUAL_QUATERNION_SHARE = 0.5;

function linearBlend(packed: Float32Array, influence: Influence, point: Vec3): Vec3 {
  const sum: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < influence.bones.length; k++) {
    const moved = transformByDualQuaternion(dualQuaternionAt(packed, influence.bones[k]!), point);
    const weight = influence.weights[k]!;
    sum[0] += moved[0] * weight;
    sum[1] += moved[1] * weight;
    sum[2] += moved[2] * weight;
  }
  return sum;
}

export function skinVertex(packed: Float32Array, influence: Influence, point: Vec3): Vec3 {
  const bulging = transformByDualQuaternion(skinnedFrame(packed, influence), point);
  const collapsing = linearBlend(packed, influence, point);
  return mix(collapsing, bulging, DUAL_QUATERNION_SHARE);
}

export function skinNormal(packed: Float32Array, influence: Influence, normal: Vec3): Vec3 {
  return rotateByQuaternion(skinnedFrame(packed, influence).real, normal);
}
