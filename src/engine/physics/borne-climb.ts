/** @central A climb onto the hoverboard as contacts that bear weight. anim/climbing-aboard.ts says what the trunk does and when each limb takes hold; `climbed` puts hands, knee and feet exactly on the board as it lies at this moment, tilted and pushed down, and solves the limbs between them and the trunk. The trunk stands on `carrier`, which follows the board a little late, so arms and legs give while the board moves. Knees that bear carry the hip above it, and feet that still reach the ground stand on it. `loadOnTheBoard` shares the weight that the water no longer carries among all that bear and says how the arms draw the board along. */
import { CLIMBING_ABOARD, climbingAboard, holdingAt, type Holding, type Role } from '../anim/climbing-aboard.ts';
import { ARM_LIMITS, inComfort, type Reached } from '../anim/reaching.ts';
import { CONTACT_RADIUS, LIMB, SIDES, sideSign, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { footPlaceOf } from '../body/arranged.ts';
import { gripAround, handOnBar } from '../body/grip.ts';
import { blendedHand, HAND_SHAPES, type HandPose, type HandShape, type HandsPose } from '../body/hands.ts';
import { enforceLimits, type MutablePose } from '../body/joint-limits.ts';
import { weightAbove } from '../body/mass-centre.ts';
import { blendedBodily, turnedBone } from '../body/pose-blend.ts';
import { bentToward, solveTwoBone } from '../body/two-bone.ts';
import { borneBy } from '../mappings/rigging/index.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { foundIn, placedBy, type Pose } from '../math/pose.ts';
import { undone } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { HOVERBOARD } from '../world/hoverboard.ts';
import { hoverboardBody } from './board-body.ts';
import { inTheWorld } from './boating.ts';

const { plank } = HOVERBOARD;
const EDGE = plank.half[1];

export const BORNE_CLIMB = {
  grips: { at: [0.18, -EDGE, plank.apart + plank.half[0] - EDGE], lies: [0, -0.12, 1], lays: 1.2, slopes: -0.25 },
  kneels: { at: [0.05, CONTACT_RADIUS.kneeL, -0.05], shin: [0.04, 0.03, -1], passes: 3 },
  arches: { hand: 0.1, foot: 0.11, knee: { comes: [0, 0.19, -0.13], leaves: [0.12, 0.12, 0.05] } },
  elbowsBack: 0.02,
  forearm: { round: 0.033, along: [0.2, 0.45, 0.7], cares: 4e5 },
  legReaches: 0.985,
  standsWithin: 0.05,
  pulls: { metres: 0.3, most: 0.07, softens: 0.03 },
} as const;

export interface Climb {
  readonly lead: Side;
  readonly reached: number;
  readonly sinceStart: number;
  readonly takes: number;
  readonly spent: number;
  readonly board: Pose;
  readonly deck: Pose;
  readonly carrier: Pose;
  readonly from: Reached;
  readonly ride: Reached;
  readonly floorAt: (at: Vec3) => number;
}

export interface Bearer {
  readonly at: Vec3;
  readonly able: number;
  readonly isOnBoard: boolean;
  readonly arm: Vec3 | null;
}

export interface Climbed {
  readonly body: Reached;
  readonly bearers: readonly Bearer[];
}

const sided = ([x, y, z]: Vec3, side: Side): Vec3 => [sideSign(side) * x, y, z];
const roleOf = (side: Side, lead: Side): Role => (side === lead ? 'lead' : 'other');
const arched = (from: Vec3, to: Vec3, share: number, up: Vec3, metres: number): Vec3 => add(mix(from, to, share), scale(up, Math.sin(Math.PI * share) * metres));

const closedOnTheEdge = (): HandShape => ({ ...gripAround(EDGE).shape, thumb: HAND_SHAPES.leaning.thumb, across: HAND_SHAPES.leaning.across });

function moved(pose: MutablePose, by: Vec3): void {
  (Object.keys(pose) as Joint[]).forEach((joint) => (pose[joint] = add(pose[joint], by)));
}

const kneelsAt = (deck: Pose, side: Side): Vec3 => placedBy(deck, sided([...BORNE_CLIMB.kneels.at], side));

function carriedByTheKnees(pose: MutablePose, { deck, lead }: Climb, { knees }: Holding): void {
  for (let pass = 0; pass < BORNE_CLIMB.kneels.passes; pass++) SIDES.forEach((side) => {
    const thigh = sub(kneelsAt(deck, side), pose[`hip${side}`]);
    moved(pose, scale(thigh, knees[roleOf(side, lead)].bears * (1 - LIMB.thigh / length(thigh))));
  });
}

function gripped(deck: Pose, shoulder: Vec3, pole: Vec3, side: Side): { readonly wrist: Vec3; readonly hand: Vec3; readonly palm: Vec3 } {
  const { at, lies, lays, slopes } = BORNE_CLIMB.grips;
  const from = foundIn(deck, shoulder);
  const bends = rotateByQuaternion(undone(deck.turn), pole);
  const lie = normalize([...lies]);
  const overTheDeck = ([x, y, z]: Vec3): Vec3 => normalize([x, Math.min(y, slopes), z]);
  const wristward = (wrist: Vec3): Vec3 => overTheDeck(add(normalize(sub(wrist, solveTwoBone(from, wrist, LIMB.upperArm, LIMB.forearm, bends).middle)), scale(lie, lays)));
  const held = handOnBar({ at: sided([...at], side), thumbward: [-sideSign(side), 0, 0], radius: EDGE }, side, wristward, lie);
  const turned = (way: Vec3): Vec3 => rotateByQuaternion(deck.turn, way);
  return { wrist: placedBy(deck, held.wrist), hand: turned(held.hand), palm: turned(held.palm) };
}

function throughTheBoard(board: Pose, elbow: Vec3, wrist: Vec3): number {
  const { round, along, cares } = BORNE_CLIMB.forearm;
  const [from, to] = [foundIn(board, elbow), foundIn(board, wrist)];
  return along.reduce((sum, share) => sum + cares * Math.max(0, round - hoverboardBody.outside(mix(from, to, share), 1)) ** 2, 0);
}

function withArm(pose: MutablePose, side: Side, { deck, board }: Climb, holds: number, up: Vec3): HandPose {
  const [shoulder, elbow, wrist, hand] = [pose[`shoulder${side}`], pose[`elbow${side}`], pose[`wrist${side}`], pose[`hand${side}`]];
  const pole = add(bentToward(shoulder, elbow, wrist), rotateByQuaternion(deck.turn, [0, 0, -BORNE_CLIMB.elbowsBack]));
  const grip = gripped(deck, shoulder, pole, side);
  const goal = arched(wrist, grip.wrist, holds, up, BORNE_CLIMB.arches.hand);
  const points = scale(normalize(mix(normalize(sub(hand, wrist)), grip.hand, holds)), LIMB.hand);
  const arm = inComfort(shoulder, goal, [LIMB.upperArm, LIMB.forearm], pole, ARM_LIMITS[side], ({ middle, end }) => ({ ...pose, [`elbow${side}`]: middle, [`wrist${side}`]: end, [`hand${side}`]: add(end, points) }), ({ middle, end }) => holds * throughTheBoard(board, middle, end));
  Object.assign(pose, { [`elbow${side}`]: arm.middle, [`wrist${side}`]: arm.end, [`hand${side}`]: add(arm.end, points) });
  return { shape: closedOnTheEdge(), palm: grip.palm, held: 1 };
}

function withLeg(pose: MutablePose, side: Side, { deck, ride, lead, floorAt }: Climb, { knees, feet }: Holding, up: Vec3): number {
  const [hip, knee, free] = [pose[`hip${side}`], pose[`knee${side}`], footPlaceOf(pose, side)];
  const lands = feet[roleOf(side, lead)];
  const stands = footPlaceOf(ride.pose, side);
  const goal = arched(free.ankle, stands.ankle, lands, up, BORNE_CLIMB.arches.foot);
  const floor = floorAt(goal) + LIMB.ankleHeight - dot(goal, up);
  const ankle = add(goal, scale(up, Math.max(0, floor)));
  const reach = (LIMB.thigh + LIMB.shin) * BORNE_CLIMB.legReaches;
  const far = length(sub(ankle, hip));
  const leg = solveTwoBone(hip, far > reach ? mix(hip, ankle, reach / far) : ankle, LIMB.thigh, LIMB.shin, add(bentToward(hip, knee, free.ankle), scale(rotateByQuaternion(deck.turn, [sideSign(side) * 0.1, 0, 1]), 0.02)));
  const { bears, isLeaving } = knees[roleOf(side, lead)];
  const swings = sided([...BORNE_CLIMB.arches.knee[isLeaving ? 'leaves' : 'comes']], side);
  const bent = add(hip, scale(normalize(sub(add(mix(leg.middle, kneelsAt(deck, side), bears), rotateByQuaternion(deck.turn, scale(swings, Math.sin(Math.PI * bears)))), hip)), LIMB.thigh));
  const lies = rotateByQuaternion(deck.turn, normalize(sided([...BORNE_CLIMB.kneels.shin], side)));
  const shin = normalize(mix(normalize(sub(leg.end, bent)), lies, bears));
  const end = add(bent, scale(shin, LIMB.shin));
  const grounded = smoothstep(-BORNE_CLIMB.standsWithin, BORNE_CLIMB.standsWithin, floor) * (1 - smoothstep(0, BORNE_CLIMB.standsWithin, far - reach));
  const level = rotateByQuaternion(deck.turn, [0, -0.1, LIMB.footReach]);
  Object.assign(pose, { [`knee${side}`]: bent, [`ankle${side}`]: end, [`toe${side}`]: add(end, scale(normalize(turnedBone(turnedBone(free.foot, level, grounded), stands.foot, lands)), LIMB.foot)) });
  return grounded * (1 - bears) * (1 - lands);
}

export function climbed(climb: Climb): Climbed {
  const { lead, reached, sinceStart, takes, spent, deck, carrier, from, ride } = climb;
  const up = normalize(deck.at);
  const holding = holdingAt(reached, sinceStart);
  const climbing = inTheWorld({ pose: climbingAboard(reached, lead, spent), hands: from.hands }, carrier).pose;
  const [rises, risen] = CLIMBING_ABOARD.rises;
  const pose = { ...blendedBodily(blendedBodily(from.pose, climbing, takes), ride.pose, smoothstep(rises, risen, reached)) } as MutablePose;
  carriedByTheKnees(pose, climb, holding);
  const onGround = SIDES.map((side) => withLeg(pose, side, climb, holding, up));
  const closed = { L: withArm(pose, 'L', climb, holding.hands, up), R: withArm(pose, 'R', climb, holding.hands, up) };
  enforceLimits(pose);
  const free = sinceStart < 0.5 ? from.hands : ride.hands;
  const hands = Object.fromEntries(SIDES.map((side) => [side, blendedHand(free[side], closed[side], holding.hands)])) as unknown as HandsPose;
  const bearers: readonly Bearer[] = [
    ...SIDES.map((side): Bearer => ({ at: mix(pose[`wrist${side}`], pose[`hand${side}`], 0.5), able: holding.hands, isOnBoard: true, arm: sub(pose[`shoulder${side}`], pose[`wrist${side}`]) })),
    ...SIDES.map((side): Bearer => ({ at: pose[`knee${side}`], able: holding.knees[roleOf(side, lead)].bears, isOnBoard: true, arm: null })),
    ...SIDES.map((side): Bearer => ({ at: pose[`ankle${side}`], able: holding.feet[roleOf(side, lead)], isOnBoard: true, arm: null })),
    ...SIDES.map((side, nth): Bearer => ({ at: pose[`ankle${side}`], able: onGround[nth]!, isOnBoard: false, arm: null })),
  ];
  return { body: { pose, hands }, bearers };
}

export interface BoardLoad {
  readonly whole: number;
  readonly across: number;
  readonly along: number;
  readonly pull: Vec3;
}

export function loadOnTheBoard(pose: BodyPose, bearers: readonly Bearer[], seat: Pose, level: number): BoardLoad {
  const { centre, share } = weightAbove(pose, (at) => length(at) - level);
  const holds = bearers.map(({ at, able }) => ({ at: foundIn(seat, at), able }));
  const loads = borneBy(holds, { centre: foundIn(seat, centre), share });
  const { metres, most, softens } = BORNE_CLIMB.pulls;
  return bearers.reduce<BoardLoad>((sum, { isOnBoard, arm }, nth) => {
    if (!isOnBoard) return sum;
    const [load, { at }] = [loads[nth]!, holds[nth]!];
    const [x, y, z] = arm ? rotateByQuaternion(undone(seat.turn), arm) : [0, 0, 0];
    const drawn = (-load * metres * y) / (y * y + softens);
    const pull = add(sum.pull, [x * drawn, 0, z * drawn]);
    return { whole: sum.whole + load, across: sum.across + load * at[0], along: sum.along + load * at[2], pull: scale(pull, Math.min(1, most / Math.max(most, length(pull)))) };
  }, { whole: 0, across: 0, along: 0, pull: [0, 0, 0] });
}
