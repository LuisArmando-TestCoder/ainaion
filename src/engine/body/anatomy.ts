import type { Vec3 } from '../math/vec3.ts';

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
export const sideSign = (side: Side): number => (side === 'L' ? -1 : 1);

export const PARENT: Readonly<Record<Joint, Joint | null>> = {
  pelvis: null, belly: 'pelvis', chest: 'belly', neck: 'chest', head: 'neck',
  hipL: 'pelvis', kneeL: 'hipL', ankleL: 'kneeL', toeL: 'ankleL',
  hipR: 'pelvis', kneeR: 'hipR', ankleR: 'kneeR', toeR: 'ankleR',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', handL: 'wristL',
  shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR', handR: 'wristR',
};

export const STATURE = 1.72;
const of = (fraction: number): number => fraction * STATURE;

export const LIMB = {
  thigh: of(0.245),
  shin: of(0.246),
  ankleHeight: of(0.039),
  footReach: of(0.1),
  hipHalfWidth: of(0.052),
  upperArm: of(0.186),
  forearm: of(0.146),
  hand: of(0.055),
  shoulderHalfWidth: of(0.105),
} as const;

const mirrored = (side: Side, point: Vec3): Vec3 => [sideSign(side) * point[0], point[1], point[2]];

function limbRest(side: Side): Partial<Record<Joint, Vec3>> {
  const ankleY = LIMB.ankleHeight;
  const kneeY = ankleY + LIMB.shin;
  const hipY = kneeY + LIMB.thigh;
  const shoulderY = of(0.815);
  const elbowY = shoulderY - LIMB.upperArm;
  const wristY = elbowY - LIMB.forearm;
  return {
    [`hip${side}`]: mirrored(side, [LIMB.hipHalfWidth, hipY, 0]),
    [`knee${side}`]: mirrored(side, [LIMB.hipHalfWidth, kneeY, 0.012]),
    [`ankle${side}`]: mirrored(side, [LIMB.hipHalfWidth, ankleY, 0]),
    [`toe${side}`]: mirrored(side, [LIMB.hipHalfWidth + 0.012, 0.03, LIMB.footReach]),
    [`shoulder${side}`]: mirrored(side, [LIMB.shoulderHalfWidth, shoulderY, -0.01]),
    [`elbow${side}`]: mirrored(side, [LIMB.shoulderHalfWidth + 0.02, elbowY, -0.025]),
    [`wrist${side}`]: mirrored(side, [LIMB.shoulderHalfWidth + 0.025, wristY, 0.01]),
    [`hand${side}`]: mirrored(side, [LIMB.shoulderHalfWidth + 0.02, wristY - LIMB.hand, 0.02]),
  };
}

export const REST_POSE = {
  pelvis: [0, of(0.555), -0.03],
  belly: [0, of(0.655), -0.01],
  chest: [0, of(0.765), 0.045],
  neck: [0, of(0.84), -0.005],
  head: [0, of(0.925), 0.02],
  ...limbRest('L'),
  ...limbRest('R'),
} as BodyPose;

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
