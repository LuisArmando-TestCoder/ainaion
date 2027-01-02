import { add, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { FIGURE_REST } from './figure-rig.ts';

export const JOINTS = [
  'pelvis', 'belly', 'chest', 'neck', 'head',
  'hipL', 'kneeL', 'ankleL', 'toeL',
  'hipR', 'kneeR', 'ankleR', 'toeR',
  'shoulderL', 'elbowL', 'wristL', 'handL',
  'shoulderR', 'elbowR', 'wristR', 'handR',
] as const;

export type Joint = (typeof JOINTS)[number];
export type BodyPose = Readonly<Record<Joint, Vec3>>;
export type Side = 'L' | 'R';

export const SIDES: readonly Side[] = ['L', 'R'];
export type BySide<Value> = Readonly<Record<Side, Value>>;
export const bySide = <Value>(each: (side: Side) => Value): BySide<Value> => Object.fromEntries(SIDES.map((side) => [side, each(side)])) as Record<Side, Value>;
export const sideSign = (side: Side): number => (side === 'L' ? -1 : 1);

export const PARENT: Readonly<Record<Joint, Joint | null>> = {
  pelvis: null, belly: 'pelvis', chest: 'belly', neck: 'chest', head: 'neck',
  hipL: 'pelvis', kneeL: 'hipL', ankleL: 'kneeL', toeL: 'ankleL',
  hipR: 'pelvis', kneeR: 'hipR', ankleR: 'kneeR', toeR: 'ankleR',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', handL: 'wristL',
  shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR', handR: 'wristR',
};

export const STATURE = 1.72;

export const ARM_HANG = {
  upperArm: [0.17, -0.985, -0.013],
  forearm: [0.064, -0.958, 0.281],
  hand: [-0.04, -0.967, 0.25],
} as const satisfies Record<string, Vec3>;

function hangingArm(bind: BodyPose, side: Side): Partial<Record<Joint, Vec3>> {
  const sign = sideSign(side);
  const reach = (from: Joint, to: Joint): number => length(sub(bind[to], bind[from]));
  const along = (direction: Vec3): Vec3 => normalize([direction[0] * sign, direction[1], direction[2]]);
  const elbow = add(bind[`shoulder${side}`], scale(along(ARM_HANG.upperArm), reach(`shoulder${side}`, `elbow${side}`)));
  const wrist = add(elbow, scale(along(ARM_HANG.forearm), reach(`elbow${side}`, `wrist${side}`)));
  const hand = add(wrist, scale(along(ARM_HANG.hand), reach(`wrist${side}`, `hand${side}`)));
  return { [`elbow${side}`]: elbow, [`wrist${side}`]: wrist, [`hand${side}`]: hand };
}

function limbsOf(rest: BodyPose) {
  const span = (a: Joint, b: Joint): number => length(sub(rest[b], rest[a]));
  return {
    thigh: span('hipR', 'kneeR'),
    shin: span('kneeR', 'ankleR'),
    foot: span('ankleR', 'toeR'),
    ankleHeight: rest.ankleR[1],
    footReach: Math.hypot(rest.toeR[0] - rest.ankleR[0], rest.toeR[2] - rest.ankleR[2]),
    hipHalfWidth: rest.hipR[0],
    upperArm: span('shoulderR', 'elbowR'),
    forearm: span('elbowR', 'wristR'),
    hand: span('wristR', 'handR'),
    shoulderHalfWidth: rest.shoulderR[0],
  } as const;
}

export type Limbs = ReturnType<typeof limbsOf>;

export interface Build {
  readonly rest: BodyPose;
  readonly limb: Limbs;
}

export function buildOf(bind: BodyPose): Build {
  const rest: BodyPose = { ...bind, ...hangingArm(bind, 'L'), ...hangingArm(bind, 'R') };
  return { rest, limb: limbsOf(rest) };
}

export const FIGURE = buildOf(FIGURE_REST);
export const REST_POSE = FIGURE.rest;
export const LIMB = FIGURE.limb;

export const BONES: readonly (readonly [Joint, Joint])[] = [
  ...JOINTS.flatMap((joint) => (PARENT[joint] ? [[PARENT[joint], joint] as const] : [])),
  ['hipL', 'hipR'],
  ['belly', 'hipL'],
  ['belly', 'hipR'],
  ['shoulderL', 'shoulderR'],
  ['neck', 'shoulderL'],
  ['neck', 'shoulderR'],
];

const HEEL_PAD = LIMB.ankleHeight - 0.001;

export const CONTACT_RADIUS: Readonly<Record<Joint, number>> = {
  pelvis: 0.09, belly: 0.1, chest: 0.12, neck: 0.05, head: 0.1,
  hipL: 0.08, kneeL: 0.055, ankleL: HEEL_PAD, toeL: 0.03,
  hipR: 0.08, kneeR: 0.055, ankleR: HEEL_PAD, toeR: 0.03,
  shoulderL: 0.06, elbowL: 0.04, wristL: 0.03, handL: 0.028,
  shoulderR: 0.06, elbowR: 0.04, wristR: 0.03, handR: 0.028,
};

export function descendants(joint: Joint): readonly Joint[] {
  const children = JOINTS.filter((candidate) => PARENT[candidate] === joint);
  return [joint, ...children.flatMap(descendants)];
}
