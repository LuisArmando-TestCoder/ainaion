/** @central A body that holds itself over its feet. `lean` carries the hips and trunk across, turning about the ground, while the chest straightens half way, the head stays level and the free leg goes the other way; `spin` is the turn the arms take on so that the rest need not, always as a pair: one forward as the other goes back, one out as the other comes in. `spread` opens both arms when the feet alone cannot hold. An arm with work to do keeps to it, and the other does its share. */
import { LIMB, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { enforceLimits, type MutablePose } from '../body/joint-limits.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, length, mix, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';

export interface Counterpoise {
  readonly lean: Vec3;
  readonly spin: Vec3;
  readonly spread: number;
  readonly busy: Readonly<Record<Side, number>>;
}

export const COUNTERPOISE = {
  headLevels: 0.6,
  chestLevels: 0.45,
  chestTwists: 0.25,
  chestTilts: 0.12,
  farthestIn: 0.12,
  otherArmHelps: 0.6,
  freeLeg: { share: 0.15, liftedFrom: 0.08, liftedBy: 0.3 },
  reaches: 0.98,
  deepest: 0.2,
  kneesAhead: 0.05,
} as const;

const [ACROSS, UP, AHEAD]: readonly [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const TRUNK: readonly Joint[] = ['pelvis', 'hipL', 'hipR', 'belly', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'handL', 'handR'];
const CHEST: readonly Joint[] = ['chest', 'neck', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'handL', 'handR'];
const LEG = LIMB.thigh + LIMB.shin;

type Turn = (vector: Vec3) => Vec3;

function turnedAbout(pose: MutablePose, joints: readonly Joint[], pivot: Vec3, turn: Turn): void {
  joints.forEach((joint) => (pose[joint] = add(pivot, turn(sub(pose[joint], pivot)))));
}

function armsTurned(pose: MutablePose, { spin, spread, busy }: Counterpoise): void {
  SIDES.forEach((side) => {
    const out = sideSign(side);
    const free = (1 - busy[side]) * (1 + COUNTERPOISE.otherArmHelps * busy[side === 'L' ? 'R' : 'L']);
    const swing = (spin[0] + out * spin[1]) * free;
    const opening = Math.max(-COUNTERPOISE.farthestIn, out * spin[2] + spread) * free;
    turnedAbout(pose, [`elbow${side}`, `wrist${side}`, `hand${side}`], pose[`shoulder${side}`], (bone) => rotateAround(rotateAround(bone, ACROSS, swing), AHEAD, out * opening));
  });
}

function beyondReach(hip: Vec3, ankle: Vec3): number {
  const [across, above, ahead] = sub(hip, ankle);
  return Math.max(0, above - Math.sqrt(Math.max(0, (LEG * COUNTERPOISE.reaches) ** 2 - across ** 2 - ahead ** 2)));
}

function sunkIntoReach(pose: BodyPose, base: BodyPose, lifted: Readonly<Record<Side, number>>): number {
  const asked = SIDES.map((side) => {
    const [hip, ankle] = [`hip${side}`, `ankle${side}`] as const;
    return (1 - lifted[side]) * (beyondReach(pose[hip], base[ankle]) - beyondReach(base[hip], base[ankle]));
  });
  return Math.min(COUNTERPOISE.deepest, Math.max(0, ...asked));
}

export function counterpoised(base: BodyPose, middle: Vec3, counterpoise: Counterpoise, floor: (point: Vec3) => number): BodyPose {
  const { lean, spin } = counterpoise;
  const pose = { ...base } as MutablePose;
  const height = Math.max(LEG, middle[1]);
  const [tips, pitches] = [-lean[0] / height, lean[2] / height];
  const leaning: Turn = (vector) => rotateAround(rotateAround(vector, AHEAD, tips), ACROSS, pitches);
  turnedAbout(pose, TRUNK, [middle[0], 0, middle[2]], leaning);
  const { headLevels, chestLevels, chestTwists, chestTilts } = COUNTERPOISE;
  const straightened = (vector: Vec3, share: number): Vec3 => rotateAround(rotateAround(vector, AHEAD, -tips * share), ACROSS, -pitches * share);
  turnedAbout(pose, ['head'], pose.neck, (vector) => straightened(vector, headLevels - chestLevels));
  turnedAbout(pose, CHEST, pose.belly, (vector) => rotateAround(rotateAround(straightened(vector, chestLevels), UP, spin[1] * chestTwists), AHEAD, spin[2] * chestTilts));
  armsTurned(pose, counterpoise);
  const { share, liftedFrom, liftedBy } = COUNTERPOISE.freeLeg;
  const liftOf = (side: Side): number => smoothstep(liftedFrom, liftedBy, base[`toe${side}`][1] - floor(base[`toe${side}`]));
  const lifted: Readonly<Record<Side, number>> = { L: liftOf('L'), R: liftOf('R') };
  const sunk = sunkIntoReach(pose, base, lifted);
  TRUNK.forEach((joint) => (pose[joint] = sub(pose[joint], [0, sunk, 0])));
  SIDES.forEach((side) => {
    const [hip, ankle] = [pose[`hip${side}`], base[`ankle${side}`]];
    const goal = add(ankle, scale([lean[0], 0, lean[2]], -share * lifted[side]));
    const pole = add(sub(base[`knee${side}`], mix(base[`hip${side}`], ankle, 0.5)), scale(AHEAD, COUNTERPOISE.kneesAhead));
    const leg = solveTwoBone(hip, goal, LIMB.thigh, LIMB.shin, pole);
    pose[`knee${side}`] = leg.middle;
    pose[`ankle${side}`] = leg.end;
    pose[`toe${side}`] = add(leg.end, sub(base[`toe${side}`], ankle));
  });
  const reached = { ...pose };
  enforceLimits(pose);
  SIDES.forEach((side) => ([`knee${side}`, `ankle${side}`, `toe${side}`] as const).forEach((joint) => (pose[joint] = mix(reached[joint], pose[joint], lifted[side]))));
  return pose;
}

export const isAtRest = ({ lean, spin, spread }: Counterpoise): boolean => length(lean) + length(spin) + spread < 1e-5;
