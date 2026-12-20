import { length, sub, type Vec3 } from '../math/vec3.ts';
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
export const sideSign = (side: Side): number => (side === 'L' ? -1 : 1);

export const PARENT: Readonly<Record<Joint, Joint | null>> = {
  pelvis: null, belly: 'pelvis', chest: 'belly', neck: 'chest', head: 'neck',
  hipL: 'pelvis', kneeL: 'hipL', ankleL: 'kneeL', toeL: 'ankleL',
  hipR: 'pelvis', kneeR: 'hipR', ankleR: 'kneeR', toeR: 'ankleR',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', handL: 'wristL',
  shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR', handR: 'wristR',
};

export const STATURE = 1.72;

export const REST_POSE: BodyPose = FIGURE_REST;

const span = (a: Joint, b: Joint): number => length(sub(REST_POSE[b], REST_POSE[a]));

export const LIMB = {
  thigh: span('hipR', 'kneeR'),
  shin: span('kneeR', 'ankleR'),
  ankleHeight: REST_POSE.ankleR[1],
  footReach: REST_POSE.toeR[2] - REST_POSE.ankleR[2],
  hipHalfWidth: REST_POSE.hipR[0],
  upperArm: span('shoulderR', 'elbowR'),
  forearm: span('elbowR', 'wristR'),
  hand: span('wristR', 'handR'),
  shoulderHalfWidth: REST_POSE.shoulderR[0],
} as const;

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
