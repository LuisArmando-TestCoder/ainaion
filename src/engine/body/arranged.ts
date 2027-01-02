/** @central Builds a whole body around its weight. The caller says where the feet go, how far the trunk leans, what the arms do and where the centre of mass must be; `arranged` moves the hips until the weight is exactly there and lets the knees follow. The jump, the landing and the somersault are all made this way, so none of them needs a drawn pose. */
import { add, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { LIMB, SIDES, type BodyPose, type Joint, type Side } from './anatomy.ts';
import { enforceKneesInLine, enforceLimits, type MutablePose } from './joint-limits.ts';
import { massCentre } from './mass-centre.ts';
import { solveTwoBone } from './two-bone.ts';

export interface FootPlace {
  readonly ankle: Vec3;
  readonly foot: Vec3;
}

export type ArmBones = Readonly<Record<'upperArm' | 'forearm' | 'hand', Vec3>>;

export interface Arrangement {
  readonly feet: Readonly<Record<Side, FootPlace>>;
  readonly lean: number;
  readonly nod?: number;
  readonly twist?: number;
  readonly tilt?: number;
  readonly arms: (pose: BodyPose, side: Side) => ArmBones;
  readonly centre: Vec3;
  readonly areKneesInLine?: boolean;
  readonly knees?: (side: Side) => Vec3;
}

const ARRANGING = { passes: 7, legsFollow: 0.72, pelvisLeans: 0.4, headLeans: 0.35, foldsTo: 0.3 } as const;
const RIGHT: Vec3 = [1, 0, 0];
const UP: Vec3 = [0, 1, 0];
const AHEAD: Vec3 = [0, 0, 1];
const KNEES_AHEAD: Vec3 = [0, 0.12, 1];
const TRUNK: readonly Joint[] = ['chest', 'neck', 'shoulderL', 'shoulderR'];

export const armBonesOf = (pose: BodyPose, side: Side): ArmBones => ({
  upperArm: sub(pose[`elbow${side}`], pose[`shoulder${side}`]),
  forearm: sub(pose[`wrist${side}`], pose[`elbow${side}`]),
  hand: sub(pose[`hand${side}`], pose[`wrist${side}`]),
});

export const footPlaceOf = (pose: BodyPose, side: Side): FootPlace => ({ ankle: pose[`ankle${side}`], foot: sub(pose[`toe${side}`], pose[`ankle${side}`]) });

export const turnedBoneToward = (from: Vec3, to: Vec3, share: number): Vec3 => scale(normalize(mix(from, to, share)), length(from) + (length(to) - length(from)) * share);

export const mixedFoot = (from: FootPlace, to: FootPlace, share: number): FootPlace => ({ ankle: mix(from.ankle, to.ankle, share), foot: turnedBoneToward(from.foot, to.foot, share) });

export const mixedArm = (from: ArmBones, to: ArmBones, share: number): ArmBones => ({
  upperArm: turnedBoneToward(from.upperArm, to.upperArm, share),
  forearm: turnedBoneToward(from.forearm, to.forearm, share),
  hand: turnedBoneToward(from.hand, to.hand, share),
});

type Trunk = Readonly<Record<'lean' | 'nod' | 'twist' | 'tilt', number>>;

function leant(base: BodyPose, { lean, nod, twist, tilt }: Trunk): MutablePose {
  const pose = { ...base } as MutablePose;
  if (lean === 0 && nod === 0 && twist === 0 && tilt === 0) return pose;
  const middle = mix(base.hipL, base.hipR, 0.5);
  const about = (pivot: Vec3, was: Vec3, point: Vec3, angle: number): Vec3 => add(pivot, rotateAround(sub(point, was), RIGHT, angle));
  pose.pelvis = about(middle, middle, base.pelvis, lean * ARRANGING.pelvisLeans);
  pose.belly = about(middle, middle, base.belly, lean * ARRANGING.pelvisLeans);
  const turned = (point: Vec3): Vec3 => (twist === 0 && tilt === 0 ? point : add(base.belly, rotateAround(rotateAround(sub(point, base.belly), UP, -twist), AHEAD, -tilt)));
  TRUNK.forEach((joint) => (pose[joint] = about(pose.belly, base.belly, turned(base[joint]), lean)));
  pose.head = about(pose.neck, base.neck, base.head, lean * ARRANGING.headLeans + nod);
  return pose;
}

function withArms(pose: MutablePose, arms: Arrangement['arms']): void {
  SIDES.forEach((side) => {
    const { upperArm, forearm, hand } = arms(pose, side);
    pose[`elbow${side}`] = add(pose[`shoulder${side}`], upperArm);
    pose[`wrist${side}`] = add(pose[`elbow${side}`], forearm);
    pose[`hand${side}`] = add(pose[`wrist${side}`], hand);
  });
}

export function posedArms(base: BodyPose, arms: Readonly<Record<Side, ArmBones>>): BodyPose {
  const pose = { ...base } as MutablePose;
  withArms(pose, (_, side) => arms[side]);
  enforceLimits(pose);
  return pose;
}

function noNearerThan(hip: Vec3, ankle: Vec3, nearest: number): Vec3 {
  const reach = sub(ankle, hip);
  const far = length(reach);
  return far >= nearest ? ankle : add(hip, scale(reach, nearest / Math.max(1e-6, far)));
}

function withLegs(pose: MutablePose, feet: Arrangement['feet'], knees: (side: Side) => Vec3): void {
  SIDES.forEach((side) => {
    const { ankle, foot } = feet[side];
    const leg = solveTwoBone(pose[`hip${side}`], noNearerThan(pose[`hip${side}`], ankle, ARRANGING.foldsTo), LIMB.thigh, LIMB.shin, knees(side));
    pose[`knee${side}`] = leg.middle;
    pose[`ankle${side}`] = leg.end;
    pose[`toe${side}`] = add(leg.end, foot);
  });
}

const UPPER: readonly Joint[] = ['pelvis', 'belly', 'chest', 'neck', 'head', 'hipL', 'hipR', 'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR'];

export function arranged(base: BodyPose, { feet, lean, nod = 0, twist = 0, tilt = 0, arms, centre, knees = () => KNEES_AHEAD, areKneesInLine = false }: Arrangement): BodyPose {
  const pose = leant(base, { lean, nod, twist, tilt });
  withLegs(pose, feet, knees);
  for (let pass = 0; pass < ARRANGING.passes; pass++) {
    withArms(pose, arms);
    const missing = scale(sub(centre, massCentre(pose)), 1 / ARRANGING.legsFollow);
    UPPER.forEach((joint) => (pose[joint] = add(pose[joint], missing)));
    withLegs(pose, feet, knees);
  }
  (areKneesInLine ? enforceKneesInLine : enforceLimits)(pose);
  return pose;
}
