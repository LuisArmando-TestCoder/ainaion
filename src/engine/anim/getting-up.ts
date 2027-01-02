/** @central How a body that lies on the ground gets back on its feet. GETTING_UP holds two ways, one for a body on its front, which pushes itself up on its hands and brings a foot under it, and one for a body on its back, which sits up, draws its feet in and rises over them. Each way is a row of stances, and a stance says only what a body does: where the hips are, how the trunk leans, where hands and feet are. `risenPose` glides through the numbers of the stances and works out the limbs anew for every moment, so a hand or foot that bears weight stays where it is on any ground, and a new way to get up is one more row. */
import { footPlaceOf } from '../body/arranged.ts';
import { LIMB, REST_POSE, SIDES, sideSign, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { bentWithinRange, type MutablePose } from '../body/joint-limits.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { frameOf } from '../body/frames.ts';
import { add, cross, dot, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { targetPose } from './gait.ts';

export interface RisingFoot {
  readonly at: Vec3;
  readonly dips: number;
  readonly knee: Vec3;
}

export interface RisingHand {
  readonly at: Vec3;
  readonly fingers: Vec3;
  readonly elbow: Vec3;
  readonly bears: number;
}

export interface RisingStance {
  readonly by: number;
  readonly hips: readonly [up: number, ahead: number];
  readonly pitch: number;
  readonly curl: number;
  readonly nod: number;
  readonly feet: Readonly<Record<'lead' | 'other', RisingFoot>>;
  readonly hands: Readonly<Record<'lead' | 'other', RisingHand>>;
}

export interface WayUp {
  readonly seconds: number;
  readonly standsAhead: number;
  readonly stances: readonly RisingStance[];
}

export type LiesOn = 'front' | 'back';
export type GroundHeight = (aside: number, ahead: number) => number;

const STANDING = targetPose(0, 0);
const MID_HIP = mix(STANDING.hipL, STANDING.hipR, 0.5);
const KNEE_AHEAD: Vec3 = [0.1, 0.3, 1];
const KNEE_DOWN: Vec3 = [0.12, -1, 0.35];
const KNEE_UP: Vec3 = [0.12, 1, 0.3];
const HAND_AHEAD: Vec3 = [0.15, -0.45, 0.9];
const HAND_LOOSE: Vec3 = [0, -0.75, 0.6];
const HAND_BEHIND: Vec3 = [0.8, -0.45, -0.35];
const foot = (at: Vec3, dips: number, knee: Vec3): RisingFoot => ({ at, dips, knee });
const hand = (at: Vec3, bears: number, fingers: Vec3, elbow: Vec3): RisingHand => ({ at, bears, fingers, elbow });
const both = <T>(each: T): { readonly lead: T; readonly other: T } => ({ lead: each, other: each });

const SOLE = LIMB.ankleHeight;
const PALM = 0.115;

function upright(ahead: number): RisingStance {
  const { ankleR, wristR, handR, shoulderR, elbowR } = STANDING;
  const moved = ([x, y, z]: Vec3): Vec3 => [x, y, z + ahead];
  return {
    by: 1,
    hips: [MID_HIP[1], ahead],
    pitch: 0,
    curl: 0,
    nod: 0,
    feet: both(foot(moved(ankleR), 0, KNEE_AHEAD)),
    hands: both(hand(moved(wristR), 0, normalize(sub(handR, wristR)), sub(elbowR, shoulderR))),
  };
}

export const GETTING_UP: Readonly<Record<LiesOn, WayUp>> = {
  front: {
    seconds: 1.75,
    standsAhead: 0.3,
    stances: [
      { by: 0, hips: [0.12, 0], pitch: 1.52, curl: 0, nod: -0.35, feet: both(foot([0.12, 0.15, -0.72], 2, KNEE_DOWN)), hands: both(hand([0.29, 0.07, 0.4], 1, HAND_AHEAD, [1, 0.7, -0.5])) },
      { by: 0.3, hips: [0.42, -0.06], pitch: 1.42, curl: 0, nod: -0.5, feet: both(foot([0.11, 0.17, -0.42], 1.9, KNEE_DOWN)), hands: both(hand([0.23, PALM, 0.42], 1, HAND_AHEAD, [1, 0.2, -0.7])) },
      { by: 0.45, hips: [0.45, -0.03], pitch: 1.25, curl: 0.05, nod: -0.5, feet: { lead: foot([0.16, 0.2, -0.06], 0.7, [0.45, 0.2, 1]), other: foot([0.11, 0.185, -0.42], 1.8, KNEE_DOWN) }, hands: { lead: hand([0.23, 0.2, 0.42], 0.4, HAND_AHEAD, [1, 0.2, -0.7]), other: hand([0.22, 0.15, 0.42], 1, HAND_AHEAD, [1, 0.2, -0.7]) } },
      { by: 0.6, hips: [0.43, 0.03], pitch: 0.7, curl: 0.1, nod: -0.3, feet: { lead: foot([0.11, SOLE + 0.007, 0.3], 0, [0.15, 0.5, 1]), other: foot([0.11, 0.215, -0.4], 1.6, KNEE_DOWN) }, hands: { lead: hand([0.15, 0.6, 0.36], 0, [0, -0.4, 0.9], [1, 0.1, -0.7]), other: hand([0.27, 0.45, 0.3], 0, HAND_LOOSE, [0.7, 0, -1]) } },
      { by: 0.8, hips: [0.66, 0.19], pitch: 0.5, curl: 0.1, nod: -0.25, feet: { lead: foot([0.1, SOLE + 0.007, 0.3], 0, [0.12, 0.4, 1]), other: foot([0.1, 0.22, 0], 0.8, KNEE_AHEAD) }, hands: { lead: hand([0.21, 0.72, 0.36], 0, [0, -0.6, 0.8], [0.7, 0, -1]), other: hand([0.28, 0.72, 0.3], 0, HAND_LOOSE, [0.5, 0, -1]) } },
      upright(0.3),
    ],
  },
  back: {
    seconds: 1.7,
    standsAhead: 0.36,
    stances: [
      { by: 0, hips: [0.12, 0], pitch: -1.48, curl: 0.08, nod: 0.25, feet: both(foot([0.13, 0.14, 0.7], -1, KNEE_UP)), hands: both(hand([0.36, 0.07, -0.12], 0.5, HAND_BEHIND, [1, 0.2, -0.3])) },
      { by: 0.32, hips: [0.12, 0.02], pitch: -0.5, curl: 0.35, nod: 0.3, feet: { lead: foot([0.12, SOLE + 0.007, 0.36], 0, KNEE_UP), other: foot([0.13, SOLE + 0.007, 0.46], 0, KNEE_UP) }, hands: { lead: hand([0.22, 0.45, 0.2], 0, HAND_LOOSE, [0.8, -0.3, -0.6]), other: hand([0.31, PALM, -0.28], 1, HAND_BEHIND, [0.6, 0.2, -1]) } },
      { by: 0.48, hips: [0.2, 0.1], pitch: 0.25, curl: 0.3, nod: 0, feet: { lead: foot([0.12, SOLE + 0.007, 0.36], 0, KNEE_UP), other: foot([0.13, SOLE + 0.007, 0.46], 0, KNEE_UP) }, hands: { lead: hand([0.2, 0.5, 0.5], 0, HAND_LOOSE, [0.8, -0.4, -0.5]), other: hand([0.34, 0.32, 0.08], 0.2, HAND_LOOSE, [0.7, 0, -1]) } },
      { by: 0.64, hips: [0.36, 0.17], pitch: 0.72, curl: 0.2, nod: -0.25, feet: { lead: foot([0.11, SOLE + 0.007, 0.36], 0, KNEE_AHEAD), other: foot([0.12, SOLE + 0.007, 0.44], 0, KNEE_AHEAD) }, hands: { lead: hand([0.2, 0.52, 0.68], 0, HAND_LOOSE, [0.8, -0.4, -0.5]), other: hand([0.27, 0.48, 0.38], 0, HAND_LOOSE, [0.8, -0.2, -0.7]) } },
      { by: 0.83, hips: [0.66, 0.29], pitch: 0.45, curl: 0.1, nod: -0.2, feet: { lead: foot([0.09, SOLE + 0.007, 0.36], 0, KNEE_AHEAD), other: foot([0.09, 0.19, 0.4], 0.15, KNEE_AHEAD) }, hands: both(hand([0.24, 0.68, 0.48], 0, HAND_LOOSE, [0.5, 0, -1])) },
      upright(0.36),
    ],
  },
};

type Numbers = readonly number[];

const flattened = ({ hips, pitch, curl, nod, feet, hands }: RisingStance): Numbers => [
  ...hips, pitch, curl, nod,
  ...[feet.lead, feet.other].flatMap(({ at, dips, knee }) => [...at, dips, ...knee]),
  ...[hands.lead, hands.other].flatMap(({ at, bears, fingers, elbow }) => [...at, bears, ...fingers, ...elbow]),
];

function stanceOf(numbers: Numbers): Omit<RisingStance, 'by'> {
  const left = [...numbers];
  const next = (): number => left.shift()!;
  const point = (): Vec3 => [next(), next(), next()];
  const footNext = (): RisingFoot => ({ at: point(), dips: next(), knee: point() });
  const handNext = (): RisingHand => ({ at: point(), bears: next(), fingers: point(), elbow: point() });
  return { hips: [next(), next()], pitch: next(), curl: next(), nod: next(), feet: { lead: footNext(), other: footNext() }, hands: { lead: handNext(), other: handNext() } };
}

const slopeBetween = (before: number, after: number, span: number): number => (after - before) / span;
const gentler = (one: number, two: number): number => (one * two <= 0 ? 0 : (2 * one * two) / (one + two));

export interface Track {
  readonly times: Numbers;
  readonly rows: readonly Numbers[];
  readonly slopes: readonly Numbers[];
}

export function trackOf(stances: readonly RisingStance[]): Track {
  const [times, rows] = [stances.map(({ by }) => by), stances.map(flattened)];
  const slopeAt = (row: number, column: number): number => {
    if (row === 0 || row === rows.length - 1) return 0;
    const into = slopeBetween(rows[row - 1]![column]!, rows[row]![column]!, times[row]! - times[row - 1]!);
    return gentler(into, slopeBetween(rows[row]![column]!, rows[row + 1]![column]!, times[row + 1]! - times[row]!));
  };
  return { times, rows, slopes: rows.map((row, index) => row.map((_, column) => slopeAt(index, column))) };
}

const TRACKS: Readonly<Record<LiesOn, Track>> = { front: trackOf(GETTING_UP.front.stances), back: trackOf(GETTING_UP.back.stances) };

export function stanceIn({ times, rows, slopes }: Track, share: number): Omit<RisingStance, 'by'> {
  const next = Math.max(1, times.findIndex((time) => time >= share));
  const span = times[next]! - times[next - 1]!;
  const t = (share - times[next - 1]!) / span;
  const [square, cube] = [t * t, t * t * t];
  const [stays, leaves, comes, arrives] = [2 * cube - 3 * square + 1, (cube - 2 * square + t) * span, 3 * square - 2 * cube, (cube - square) * span];
  return stanceOf(rows[next]!.map((to, column) => stays * rows[next - 1]![column]! + leaves * slopes[next - 1]![column]! + comes * to + arrives * slopes[next]![column]!));
}

export const stanceAt = (way: LiesOn, share: number): Omit<RisingStance, 'by'> => stanceIn(TRACKS[way], share);

const RIGHT: Vec3 = [1, 0, 0];
const TILT_PROBE = 0.35;
const TRUNK: readonly Joint[] = ['chest', 'neck', 'shoulderL', 'shoulderR'];

function trunkOf({ hips: [high, ahead], pitch, curl, nod }: Omit<RisingStance, 'by'>, ground: GroundHeight): MutablePose {
  const rises = Math.atan((ground(0, ahead + TILT_PROBE) - ground(0, ahead - TILT_PROBE)) / (2 * TILT_PROBE));
  const lean = pitch - rises * Math.abs(Math.sin(pitch));
  const middle: Vec3 = [0, high + ground(0, ahead), ahead];
  const turned = (from: Vec3, to: Vec3, angle: number): Vec3 => rotateAround(sub(to, from), RIGHT, angle);
  const pose = { ...STANDING } as MutablePose;
  (['pelvis', 'belly', 'hipL', 'hipR'] as const).forEach((joint) => (pose[joint] = add(middle, turned(MID_HIP, STANDING[joint], lean))));
  TRUNK.forEach((joint) => (pose[joint] = add(pose.belly, turned(STANDING.belly, STANDING[joint], lean + curl))));
  pose.head = add(pose.neck, turned(STANDING.neck, STANDING.head, lean + curl + nod));
  return pose;
}

const sided = ([x, y, z]: Vec3, side: Side): Vec3 => [sideSign(side) * x, y, z];

function overGround(at: Vec3, side: Side, ground: GroundHeight): Vec3 {
  const [x, y, z] = sided(at, side);
  return [x, y + ground(x, z), z];
}

export const risenPose = (way: LiesOn, lead: Side, share: number, ground: GroundHeight): BodyPose => stancePose(stanceAt(way, share), lead, ground);

export function stancePose(stance: Omit<RisingStance, 'by'>, lead: Side, ground: GroundHeight): BodyPose {
  const pose = trunkOf(stance, ground);
  SIDES.forEach((side) => {
    const which = side === lead ? 'lead' : 'other';
    const [stands, reaches] = [stance.feet[which], stance.hands[which]];
    const leg = solveTwoBone(pose[`hip${side}`], overGround(stands.at, side, ground), LIMB.thigh, LIMB.shin, sided(stands.knee, side));
    const arm = solveTwoBone(pose[`shoulder${side}`], overGround(reaches.at, side, ground), LIMB.upperArm, LIMB.forearm, sided(reaches.elbow, side));
    pose[`knee${side}`] = leg.middle;
    pose[`ankle${side}`] = leg.end;
    pose[`toe${side}`] = add(leg.end, rotateAround(footPlaceOf(REST_POSE, side).foot, RIGHT, stands.dips));
    pose[`elbow${side}`] = arm.middle;
    pose[`wrist${side}`] = arm.end;
    pose[`hand${side}`] = add(arm.end, scale(normalize(sided(reaches.fingers, side)), LIMB.hand));
  });
  return bentWithinRange(pose);
}

export const bearingOf = (way: LiesOn, lead: Side, share: number): Readonly<Record<Side, number>> => {
  const { hands } = stanceAt(way, share);
  const bears = (side: Side): number => Math.max(0, Math.min(1, (side === lead ? hands.lead : hands.other).bears));
  return { L: bears('L'), R: bears('R') };
};

export interface LyingBody {
  readonly on: LiesOn;
  readonly facing: Vec3;
  readonly lead: Side;
}

const SEATED_SHARE = 0.3;

export function lyingAs(pose: BodyPose, up: Vec3): LyingBody {
  const [pelvis, chest] = [frameOf(pose, 'pelvis'), frameOf(pose, 'chest')];
  const on: LiesOn = dot(add(pelvis.forward, chest.forward), up) > 0 ? 'back' : 'front';
  const along = scale(sub(pose.neck, pose.pelvis), on === 'back' ? -1 : 1);
  const flat = tangentPart(add(along, scale(pelvis.forward, SEATED_SHARE)), up);
  const facing = dot(flat, flat) > 1e-6 ? normalize(flat) : normalize(cross(pelvis.right, up));
  const [left, right] = SIDES.map((side) => dot(sub(pose[`ankle${side}`], pose.pelvis), facing));
  return { on, facing, lead: left! > right! ? 'L' : 'R' };
}
