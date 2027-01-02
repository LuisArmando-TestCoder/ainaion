/** @central A body that is wound up from the head down, whatever it was doing: `windings` are the turns of neck, waist, hips and legs about its right, up and ahead axes, as the rigging engine winds them (mappings/rigging/spin.ts). Each part is turned with everything that carries it, about the joint it sits on. `sways` carries the trunk over its support, and where a hand `reaches` for something, the trunk unwinds and bows toward it until the arm is long enough. The feet stay where they stand, so the knees take what the legs turn, and where a crouch or a twist would drag a foot away the hips rise and unwind, and the knees go out over the toes, until both feet can stay. */
import { type BodyPose, type Joint, LIMB, SIDES, type Side, sideSign } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import type { MutablePose } from '../body/joint-limits.ts';
import type { AboutEach } from '../mappings/rigging/index.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { joined, turnAbout } from '../math/quaternion.ts';
import { add, cross, distanceBetween, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { FootGesture } from './trick-gestures.ts';
import { type FootGoal, standingOn } from './stepping-across.ts';

const PARTS = { neck: 0, waist: 1, hips: 2, legs: 3 } as const;
const HEAD: readonly Joint[] = ['head'];
const HIPS: readonly Joint[] = ['hipL', 'hipR', 'belly'];
const CHEST: readonly Joint[] = ['chest', 'neck', ...SIDES.flatMap((side): Joint[] => [`shoulder${side}`, `elbow${side}`, `wrist${side}`, `hand${side}`])];
const UP: Vec3 = [0, 1, 0];
const STILL: Vec3 = [0, 0, 0];
const ARM_REACH = (LIMB.upperArm + LIMB.forearm) * 0.99;

export const BOWS = { hips: 0.5, waist: 0.7, aside: 0.5, squares: 0.6 } as const;

export const STAYING_FEET: { readonly strays: number; readonly rises: number; readonly tries: readonly number[]; readonly halvings: number } = { strays: 0.02, rises: 0.5, tries: [0.1, 0.2, 0.3, 0.45, 0.65, 1], halvings: 3 };

function leastThat(holds: (body: BodyPose) => boolean, at: (share: number) => BodyPose): BodyPose {
  const wanted = at(0);
  if (holds(wanted)) return wanted;
  const { tries, halvings } = STAYING_FEET;
  const found = tries.findIndex((share) => holds(at(share)));
  if (found < 0) return at(1);
  let [least, most] = [tries[found - 1] ?? 0, tries[found]!];
  for (let halved = 0; halved < halvings; halved++) {
    const middle = (least + most) / 2;
    if (holds(at(middle))) most = middle;
    else least = middle;
  }
  return at(most);
}

export interface Reach {
  readonly side: Side;
  readonly at: Vec3;
  readonly share: number;
}

export interface Wound {
  readonly windings: AboutEach<readonly number[]>;
  readonly feet: Readonly<Record<Side, FootGoal>>;
  readonly sways?: Vec3;
  readonly moved?: Readonly<Record<Side, FootGesture>> | undefined;
  readonly reaches?: readonly Reach[];
}

interface Eased {
  readonly below: number;
  readonly above: number;
}

function woundOver(pose: BodyPose, { windings, sways = STILL, reaches = [] }: Wound, goals: Readonly<Record<Side, FootGoal>>, { below, above }: Eased): BodyPose {
  const turnsIn = (axis: 0 | 1 | 2, from: number): number => windings[axis].reduce((sum, turn, part) => (part < from ? sum : sum + turn * (1 - above) * (part < PARTS.hips ? 1 : 1 - below)), 0);
  const turnOf = (from: number): Quaternion => joined(turnAbout(UP, turnsIn(1, from)), joined(turnAbout([1, 0, 0], turnsIn(0, from)), turnAbout([0, 0, 1], turnsIn(2, from))));
  const bows = reaches.reduce((most, { share }) => Math.max(most, share), 0) * above;
  const { right, forward } = frameOf(pose, 'pelvis');
  const square = Math.atan2(forward[2], Math.abs(forward[0])) * Math.sign(forward[0]) * BOWS.squares * bows;
  const [side, ahead] = [rotateAround(right, UP, square), rotateAround(forward, UP, square)];
  const towardHands = reaches.reduce((sum, { side: hand, share }) => sum - sideSign(hand) * share, 0) * above * BOWS.aside;
  const bowed = (from: number): Quaternion => {
    const isTrunk = from < PARTS.hips;
    const folds = turnAbout(side, (BOWS.hips + (isTrunk ? BOWS.waist : 0)) * bows);
    return joined(turnAbout(ahead, isTrunk ? towardHands : 0), joined(folds, joined(turnAbout(UP, square), turnOf(from))));
  };
  const risen = add(sways, [0, STAYING_FEET.rises * below, 0]);
  const wound = Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, add(at, risen)])) as unknown as MutablePose;
  const turned = (joints: readonly Joint[], pivot: Joint, turn: Quaternion): void => {
    const about = wound[pivot];
    joints.forEach((joint) => (wound[joint] = add(about, rotateByQuaternion(turn, sub(pose[joint], pose[pivot])))));
  };
  turned(HIPS, 'pelvis', bowed(PARTS.hips));
  turned(CHEST, 'belly', bowed(PARTS.waist));
  turned(HEAD, 'neck', turnOf(PARTS.neck));
  SIDES.forEach((side) => {
    const [knee, hip] = [`knee${side}`, `hip${side}`] as const;
    turned([knee], hip, turnOf(PARTS.legs));
    const overTheToes = add(mix(wound[hip], goals[side].ankle, 0.5), scale(normalize(goals[side].foot), LIMB.thigh));
    const aheadOfTheHips = add(wound[hip], scale(ahead, LIMB.thigh));
    wound[knee] = mix(mix(wound[knee], overTheToes, below), aheadOfTheHips, bows);
    wound[`ankle${side}`] = goals[side].ankle;
  });
  return wound;
}

export function woundUp(pose: BodyPose, wound: Wound): BodyPose {
  const { feet, moved, reaches = [] } = wound;
  const goalOf = (side: Side): FootGoal => {
    const { ankle, foot } = feet[side];
    return moved ? { ankle: add(ankle, moved[side].by), foot: rotateAround(foot, normalize(cross(UP, foot)), moved[side].dips) } : { ankle, foot };
  };
  const goals = { L: goalOf('L'), R: goalOf('R') };
  const areFeetThere = (body: BodyPose): boolean => SIDES.every((side) => distanceBetween(body[`ankle${side}`], goals[side].ankle) < STAYING_FEET.strays);
  const withFeetThere = (above: number): BodyPose => leastThat(areFeetThere, (below) => standingOn(woundOver(pose, wound, goals, { below, above }), goals, UP));
  const areHandsNear = (body: BodyPose): boolean => reaches.every(({ side, at, share }) => distanceBetween(body[`shoulder${side}`], at) * share < ARM_REACH);
  return leastThat(areHandsNear, withFeetThere);
}
