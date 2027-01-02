import { blendDualQuaternions, DUAL_QUATERNION_FLOATS, dualQuaternionFromRigid, rotateByQuaternion, transformByDualQuaternion, type DualQuaternion } from '../math/dual-quaternion.ts';
import { once } from '../math/made-once.ts';
import { add, cross, distanceBetween, dot, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { PARENT, sideSign, type BodyPose, type Joint, type Side } from './anatomy.ts';
import { BODIES, type Physique } from './bodies.ts';
import { FIGURE_BONES, FIGURE_REST } from './figure-rig.ts';
import { frameOf, orthogonalTo, type FrameName } from './frames.ts';
import { DRAWN_BONES, HAND_SIDES, turnBone } from './hand-rig.ts';
import { createFingerFolding, EASY_HANDS, fingersOf, palmOf, turnedBy as apply, type HandPose, type HandsPose, type Rigid } from './hands.ts';
import { armTwist } from './arm-joints.ts';
import { breastboneOf, createShoulderGirdle } from './shoulder-girdle.ts';
import { bentToward, solveTwoBone } from './two-bone.ts';

const PELVIS_BONES: ReadonlySet<Joint> = new Set(['belly', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR']);
const PARALLEL = 0.8;

type Basis = readonly [Vec3, Vec3, Vec3];

function parentOf(child: Joint): Joint {
  return PARENT[child]!;
}

const COLLARBONE_OF: Readonly<Partial<Record<Joint, Side>>> = { shoulderL: 'L', shoulderR: 'R' };

function rootOf(pose: BodyPose, child: Joint, frames: BodyPose): Vec3 {
  const side = COLLARBONE_OF[child];
  return side ? breastboneOf(frames, side) : pose[parentOf(child)];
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
    const along = normalize(sub(FIGURE_REST[child], rootOf(FIGURE_REST, child, FIGURE_REST)));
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
  const along = normalize(sub(pose[child], rootOf(pose, child, frames)));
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

export type BoneTransform = Rigid;

function withHeldHands(drawn: BodyPose, posed: BodyPose, hands: HandsPose, { upperArm, forearm }: { readonly upperArm: number; readonly forearm: number }): BodyPose {
  const kept = HAND_SIDES.filter((side) => hands[side].held > 0).flatMap((side) => {
    const [shoulder, wrist] = [drawn[`shoulder${side}`], drawn[`wrist${side}`]];
    const goal = mix(wrist, posed[`wrist${side}`], hands[side].held);
    const arm = solveTwoBone(shoulder, goal, upperArm, forearm, bentToward(posed[`shoulder${side}`], posed[`elbow${side}`], posed[`wrist${side}`]));
    return [[`elbow${side}`, arm.middle], [`wrist${side}`, arm.end], [`hand${side}`, add(arm.end, sub(posed[`hand${side}`], posed[`wrist${side}`]))]] as const;
  });
  return kept.length === 0 ? drawn : ({ ...drawn, ...Object.fromEntries(kept) } as BodyPose);
}

function rolled(basis: Basis, angle: number): Basis {
  const side = rotateAround(basis[1], basis[0], angle);
  return [basis[0], side, cross(basis[0], side)];
}

export const ARM_ROLL = { forearmTakes: 1.75 } as const;

interface ArmRolls {
  readonly upper: number;
  readonly hand: number;
}

const ARM_BONES: ReadonlyMap<Joint, Side> = new Map(HAND_SIDES.flatMap((side) => ([`elbow${side}`, `wrist${side}`, `hand${side}`] as const).map((bone) => [bone, side] as const)));

interface DrawnFrom {
  readonly figure: (child: Joint) => BoneTransform;
  readonly turning: (side: Side) => BoneTransform;
}

function rollsOf(pose: BodyPose, side: Side, resting: Vec3, { palm, held }: HandPose): ArmRolls {
  if (held <= 0) return { upper: 0, hand: 0 };
  const hand = held * sideSign(side) * (armTwist(pose, side, palm) - armTwist(pose, side, resting));
  return { upper: Math.sign(hand) * Math.max(0, Math.abs(hand) - ARM_ROLL.forearmTakes), hand };
}

export interface Skinning {
  readonly turnOf: (posed: BodyPose, child: Joint) => readonly number[];
  readonly palmDrawn: (posed: BodyPose, side: Side) => Vec3;
  readonly boneDrawn: (posed: BodyPose, hands?: HandsPose) => (bone: string) => BoneTransform;
  readonly boneTransforms: (posed: BodyPose, headTurn?: number, chestSwell?: number, hands?: HandsPose) => BoneTransform[];
  readonly boneDualQuaternions: (pose: BodyPose, headTurn?: number, chestSwell?: number, hands?: HandsPose, target?: Float32Array) => Float32Array;
}

export function createSkinning({ rest, hands: handRest }: Pick<Physique, 'rest' | 'hands'>): Skinning {
  const restBases = new Map(FIGURE_BONES.map((child) => [child, boneBasis(rest, child)]));
  const withGirdle = createShoulderGirdle(rest);
  const folded = createFingerFolding(handRest);
  const arm = { upperArm: distanceBetween(rest.shoulderR, rest.elbowR), forearm: distanceBetween(rest.elbowR, rest.wristR) };
  const turnFrom = (child: Joint, basis: Basis): number[] => rotationBetween(restBases.get(child)!, basis);
  const drawnFrom = (posed: BodyPose, headTurn: number, chestSwell: number, hands: HandsPose): DrawnFrom => {
    const chest = frameOf(posed, 'chest');
    const pose = withHeldHands(withGirdle(posed), posed, hands, arm);
    const swelling = add(scale(chest.forward, chestSwell), scale(chest.up, chestSwell * SWELL_LIFT));
    const placedAs = (child: Joint, basis: Basis): BoneTransform => {
      const rotation = turnFrom(child, basis);
      const placed = sub(rootOf(pose, child, posed), apply(rotation, rootOf(rest, child, rest)));
      return { rotation, translation: add(placed, scale(swelling, CHEST_SWELL_SHARE[child] ?? 0)) };
    };
    const rollsOn = (side: Side): (() => ArmRolls) => once(() => rollsOf(pose, side, palmOf(turnFrom(`hand${side}`, boneBasis(pose, `hand${side}`, 0, posed))), hands[side]));
    const rolls: Readonly<Record<Side, () => ArmRolls>> = { L: rollsOn('L'), R: rollsOn('R') };
    const rollOf = (child: Joint): number => {
      const side = ARM_BONES.get(child);
      if (!side) return 0;
      return child === `hand${side}` ? rolls[side]().hand : rolls[side]().upper;
    };
    return {
      figure: (child) => {
        const [basis, roll] = [boneBasis(pose, child, headTurn, posed), rollOf(child)];
        return placedAs(child, roll === 0 ? basis : rolled(basis, roll));
      },
      turning: (side) => placedAs(`wrist${side}`, rolled(boneBasis(pose, `wrist${side}`, 0, posed), rolls[side]().hand)),
    };
  };
  const boneTransforms: Skinning['boneTransforms'] = (posed, headTurn = 0, chestSwell = 0, hands = EASY_HANDS) => {
    const { figure, turning } = drawnFrom(posed, headTurn, chestSwell, hands);
    const body = FIGURE_BONES.map(figure);
    return [...body, ...HAND_SIDES.flatMap((side) => [turning(side), ...fingersOf(body[FIGURE_BONES.indexOf(`hand${side}`)]!, hands[side].shape, side, folded)])];
  };
  const boneDrawn: Skinning['boneDrawn'] = (posed, hands = EASY_HANDS) => {
    const { figure, turning } = drawnFrom(posed, 0, 0, hands);
    return (bone) => {
      const side = HAND_SIDES.find((one) => bone === turnBone(one));
      return side ? turning(side) : figure(bone as Joint);
    };
  };
  return {
    turnOf: (posed, child) => turnFrom(child, boneBasis(posed, child)),
    palmDrawn: (posed, side) => palmOf(turnFrom(`hand${side}`, boneBasis(posed, `hand${side}`))),
    boneDrawn,
    boneTransforms,
    boneDualQuaternions: (pose, headTurn = 0, chestSwell = 0, hands = EASY_HANDS, target = new Float32Array(DRAWN_BONES.length * DUAL_QUATERNION_FLOATS)) => {
      boneTransforms(pose, headTurn, chestSwell, hands).forEach(({ rotation, translation }, index) => {
        const { real, dual } = dualQuaternionFromRigid(rotation, translation);
        target.set([...real, ...dual], index * DUAL_QUATERNION_FLOATS);
      });
      return target;
    },
  };
}

export const { turnOf, palmDrawn, boneTransforms, boneDualQuaternions } = createSkinning(BODIES.male);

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
