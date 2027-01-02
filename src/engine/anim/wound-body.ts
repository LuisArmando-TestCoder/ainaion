/** @central A body that is wound up from the head down, whatever it was doing: `windings` are the turns of neck, waist, hips and legs about its right, up and ahead axes, as the rigging engine winds them (mappings/rigging/spin.ts). Each part is turned with everything that carries it, about the joint it sits on. The feet stay where they stand, so the knees take what the legs turn, and where a crouch or a twist would drag a foot away the hips rise and unwind, and the knees go out over the toes, until both feet can stay. */
import { type BodyPose, type Joint, LIMB, SIDES, type Side } from '../body/anatomy.ts';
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

function woundOver(pose: BodyPose, windings: AboutEach<readonly number[]>, goals: Readonly<Record<Side, FootGoal>>, easesBelow: number): BodyPose {
  const turnsIn = (axis: 0 | 1 | 2, from: number): number => windings[axis].reduce((sum, turn, part) => (part < from ? sum : sum + turn * (part < PARTS.hips ? 1 : 1 - easesBelow)), 0);
  const turnOf = (from: number): Quaternion => joined(turnAbout(UP, turnsIn(1, from)), joined(turnAbout([1, 0, 0], turnsIn(0, from)), turnAbout([0, 0, 1], turnsIn(2, from))));
  const risen = [0, STAYING_FEET.rises * easesBelow, 0] as const;
  const wound = Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, add(at, risen)])) as unknown as MutablePose;
  const turned = (joints: readonly Joint[], pivot: Joint, turn: Quaternion): void => {
    const about = wound[pivot];
    joints.forEach((joint) => (wound[joint] = add(about, rotateByQuaternion(turn, sub(pose[joint], pose[pivot])))));
  };
  turned(HIPS, 'pelvis', turnOf(PARTS.hips));
  turned(CHEST, 'belly', turnOf(PARTS.waist));
  turned(HEAD, 'neck', turnOf(PARTS.neck));
  SIDES.forEach((side) => {
    const [knee, hip] = [`knee${side}`, `hip${side}`] as const;
    turned([knee], hip, turnOf(PARTS.legs));
    const overTheToes = add(mix(wound[hip], goals[side].ankle, 0.5), scale(normalize(goals[side].foot), LIMB.thigh));
    wound[knee] = mix(wound[knee], overTheToes, easesBelow);
    wound[`ankle${side}`] = goals[side].ankle;
  });
  return wound;
}

export function woundUp(pose: BodyPose, windings: AboutEach<readonly number[]>, feet: Readonly<Record<Side, FootGoal>>, moved?: Readonly<Record<Side, FootGesture>>): BodyPose {
  const goalOf = (side: Side): FootGoal => {
    const { ankle, foot } = feet[side];
    return moved ? { ankle: add(ankle, moved[side].by), foot: rotateAround(foot, normalize(cross(UP, foot)), moved[side].dips) } : { ankle, foot };
  };
  const goals = { L: goalOf('L'), R: goalOf('R') };
  const areFeetThere = (body: BodyPose): boolean => SIDES.every((side) => distanceBetween(body[`ankle${side}`], goals[side].ankle) < STAYING_FEET.strays);
  return leastThat(areFeetThere, (share) => standingOn(woundOver(pose, windings, goals, share), goals, UP));
}
