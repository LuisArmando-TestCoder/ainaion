/** @central The way onto the hoverboard and down from it, as a motion of two bodies that bear on each other. `gettingOn` looks at the water and the height of the deck and picks the way: a step from the ground or out of shallow water, or a climb over the edge for whoever swims or wades deep. `gettingOff` is a step down to free ground beside the board. `boarded` carries either one on: the board kneels for it, gives under the first foot, tilts toward the weight on springs and drifts from the push, and the body follows anim/stepping-across.ts or anim/climbing-aboard.ts from the pose it had to the pose of the ride, so neither ever jumps. */
import { climbingAboard, CLIMBING_ABOARD, entersAt, pressingAboard } from '../anim/climbing-aboard.ts';
import type { Reached } from '../anim/reaching.ts';
import { footAcross, standingOn, steppedAcross, STEPPING_ACROSS, weightAcross } from '../anim/stepping-across.ts';
import { footPlaceOf } from '../body/arranged.ts';
import { LIMB, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { blendedHand, blendedHands, HAND_SHAPES } from '../body/hands.ts';
import { blendedBodily } from '../body/pose-blend.ts';
import { type Sprung, sprungTo, sprungToward, type Weight, weightCentre } from '../mappings/rigging/index.ts';
import { foundIn, type Pose, riding as carriedOn } from '../math/pose.ts';
import { joined, turnAbout, turnToBasis } from '../math/quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/index.ts';
import { inTheWorld } from './boating.ts';
import { carriedPose } from './gateway.ts';

export const GETTING_ABOARD = {
  seconds: { on: 1.25, off: 1.05, deeper: 0.7 },
  quickens: { perSpeed: 0.28, most: 2.6 },
  stepsUpTo: 0.62,
  comes: { metresPerSecond: 1.9, least: 0.3, most: 0.55 },
  waitsForBoard: 0.55,
  kneels: { land: 0.1, water: 0.16 },
  sinks: { rate: 9, damping: 0.32 },
  tilts: { rate: 7, damping: 0.3 },
  drifts: { rate: 4.5, damping: 0.55 },
  gives: { down: 0.55, aside: 0.5, onWater: 1.7 },
  leans: { roll: 1.15, pitch: 0.3, most: 0.24 },
  bears: { from: -0.55, wholly: 0.35 },
  takesUp: 0.27,
} as const;

interface Sway {
  readonly sinks: Sprung<number>;
  readonly roll: Sprung<number>;
  readonly pitch: Sprung<number>;
  readonly drifts: Sprung<Vec3>;
}

export type WayAboard = 'steps' | 'climbs' | 'alights';

export interface Aboard {
  readonly way: WayAboard;
  readonly from: Reached;
  readonly left: BodyPose;
  readonly aside: Vec3;
  readonly first: Side;
  readonly comesIn: number;
  readonly spent: number;
  readonly seconds: number;
  readonly enters: number;
  readonly isOnWater: boolean;
  readonly sway: Sway;
}

export interface Beginning {
  readonly body: Reached;
  readonly stood: Vec3;
  readonly speed: number;
  readonly isSwimming: boolean;
  readonly depth: number;
}

const STILL: Sprung<number> = { value: 0, speed: 0 };
const WEIGHTS: readonly (readonly [Joint, number])[] = [['pelvis', 0.34], ['chest', 0.34], ['head', 0.08], ['kneeL', 0.08], ['kneeR', 0.08], ['ankleL', 0.04], ['ankleR', 0.04]];
const NOWHERE: Vec3 = [0, 0, 0];

const lasting = (seconds: number, speed: number): number => seconds / Math.min(GETTING_ABOARD.quickens.most, 1 + speed * GETTING_ABOARD.quickens.perSpeed);
const kneeling = (isOnWater: boolean): number => GETTING_ABOARD.kneels[isOnWater ? 'water' : 'land'];
const atRest = (sinks: number): Sway => ({ sinks: { value: sinks, speed: 0 }, roll: STILL, pitch: STILL, drifts: { value: NOWHERE, speed: NOWHERE } });

export function gettingOn({ body, stood, speed, isSwimming, depth }: Beginning, from: Pose, deck: Pose): Aboard {
  const up = normalize(deck.at);
  const nose = rotateByQuaternion(deck.turn, [0, 0, 1]);
  const right = cross(up, nose);
  const aside = sub(stood, deck.at);
  const stepsUp = dot(sub(deck.at, stood), up) - kneeling(depth > 0);
  const isClimbing = isSwimming || stepsUp > GETTING_ABOARD.stepsUpTo;
  const { metresPerSecond, least, most } = GETTING_ABOARD.comes;
  const quick = lasting(1, speed);
  const comesIn = Math.max(least, Math.min(most, distanceBetween(from.at, deck.at) / metresPerSecond)) * quick;
  const isOnTheRight = dot(aside, right) > 0;
  const seat = add(deck.at, scale(up, -kneeling(depth > 0)));
  const enters = isClimbing && !isSwimming ? entersAt(dot(sub(body.pose.pelvis, seat), up)) : 0;
  const seconds = isClimbing ? CLIMBING_ABOARD.seconds * (1 - enters) : lasting(GETTING_ABOARD.seconds.on + depth * GETTING_ABOARD.seconds.deeper, speed);
  return { way: isClimbing ? 'climbs' : 'steps', from: body, left: body.pose, aside, first: isOnTheRight ? 'L' : 'R', comesIn, spent: 0, seconds: seconds + comesIn * GETTING_ABOARD.waitsForBoard, enters, isOnWater: depth > 0, sway: atRest(-kneeling(depth > 0)) };
}

export function gettingOff(body: Reached, ground: Vec3, deck: Pose, speed: number, isOnWater: boolean): Aboard {
  const aside = sub(ground, deck.at);
  const right = cross(normalize(deck.at), rotateByQuaternion(deck.turn, [0, 0, 1]));
  return { way: 'alights', from: body, left: body.pose, aside, first: dot(aside, right) > 0 ? 'R' : 'L', comesIn: 0, spent: 0, seconds: lasting(GETTING_ABOARD.seconds.off, speed), enters: 0, isOnWater, sway: atRest(0) };
}

export const listensFrom = (aboard: Aboard): boolean => aboard.way !== 'alights' && shareOf(aboard) >= STEPPING_ACROSS.weight[1];
export const isGoofy = (stood: Vec3, deck: Pose): boolean => dot(sub(stood, deck.at), cross(normalize(deck.at), rotateByQuaternion(deck.turn, [0, 0, 1]))) > 0;

export function shareOf({ spent, seconds, comesIn }: Aboard): number {
  const waits = comesIn * GETTING_ABOARD.waitsForBoard;
  return Math.max(0, Math.min(1, (spent - waits) / (seconds - waits)));
}

export const hasArrived = (aboard: Aboard): boolean => aboard.spent >= aboard.seconds;
export const boardComes = ({ spent, comesIn }: Aboard): number => (comesIn > 0 ? smoothstep(0, 1, spent / comesIn) : 1);

export function standsAside(aboard: Aboard): number {
  const share = shareOf(aboard);
  if (aboard.way === 'alights') return weightAcross(share);
  return 1 - (aboard.way === 'steps' ? weightAcross(share) : smoothstep(0.2, 0.75, share));
}

const seatUnder = (frame: Pose, { sway: { sinks, roll, pitch, drifts } }: Aboard): Pose => {
  const swayed = carriedOn(frame, { at: NOWHERE, turn: joined(turnAbout([0, 0, 1], roll.value), turnAbout([1, 0, 0], pitch.value)), size: 1 });
  return { ...swayed, at: add(add(swayed.at, drifts.value), scale(normalize(frame.at), sinks.value)) };
};

function climbed(aboard: Aboard, seat: Pose, ground: BodyPose, ride: BodyPose, floorAt: (at: Vec3) => number): BodyPose {
  const share = shareOf(aboard);
  const reached = aboard.enters + (1 - aboard.enters) * share;
  const up = rotateByQuaternion(seat.turn, [0, 1, 0]);
  const across = normalize(tangentPart(scale(aboard.aside, -1), up));
  const nose = rotateByQuaternion(seat.turn, [0, 0, 1]);
  const facing: Pose = { at: seat.at, turn: turnToBasis(cross(up, across), up, across), size: 1 };
  const lead: Side = dot(cross(up, across), nose) > 0 ? 'R' : 'L';
  const climbing = inTheWorld({ pose: climbingAboard(reached, lead, aboard.spent), hands: aboard.from.hands }, facing).pose;
  const takes = smoothstep(0, GETTING_ABOARD.takesUp, share);
  const taken = blendedBodily(ground, climbing, takes);
  const { onDeck, rises } = CLIMBING_ABOARD;
  const body = blendedBodily(taken, ride, smoothstep(rises[0], rises[1], reached));
  const over = normalize(seat.at);
  const goal = (side: Side) => {
    const [leaves, arrives] = onDeck[side === lead ? 'lead' : 'other'];
    const on = smoothstep(leaves, arrives, reached);
    const [hangs, stands] = [footPlaceOf(taken, side), footPlaceOf(ride, side)];
    const ankle = mix(hangs.ankle, stands.ankle, on);
    const lifted = add(ankle, scale(over, Math.sin(Math.PI * on) * STEPPING_ACROSS.lifts));
    return { ankle: add(lifted, scale(over, Math.max(0, floorAt(lifted) + LIMB.ankleHeight - dot(lifted, over)))), foot: mix(hangs.foot, stands.foot, on) };
  };
  return standingOn(body, { L: goal('L'), R: goal('R') }, over);
}

function loadOf(aboard: Aboard, seat: Pose, pose: BodyPose): number {
  if (aboard.way === 'climbs') return smoothstep(GETTING_ABOARD.bears.from, GETTING_ABOARD.bears.wholly, foundIn(seat, pose.pelvis)[1]);
  const on = weightAcross(shareOf(aboard));
  return aboard.way === 'alights' ? 1 - on : Math.max(on, 0.12 * footAcross(shareOf(aboard), true));
}

function swayed(before: Aboard, after: Aboard, seat: Pose, pose: BodyPose, seconds: number): Sway {
  const { sinks, tilts, drifts, gives, leans } = GETTING_ABOARD;
  const { sway, isOnWater, aside, way } = after;
  const load = loadOf(after, seat, pose);
  const centre = weightCentre(WEIGHTS.map(([joint, share]): Weight => [foundIn(seat, pose[joint]), share]));
  const tilt = (offset: number, per: number): number => Math.max(-leans.most, Math.min(leans.most, offset * per * load * (1 - smoothstep(0.85, 1, shareOf(after)))));
  const touches = (isFirst: boolean): boolean => footAcross(shareOf(before), isFirst) < 0.97 && footAcross(shareOf(after), isFirst) >= 0.97;
  const pushed = way === 'climbs' ? 0 : touches(true) ? 1 : touches(false) ? 0.5 : 0;
  const softer = isOnWater ? gives.onWater : 1;
  const away = scale(normalize(tangentPart(aside, normalize(seat.at))), -gives.aside * softer * pushed * (way === 'alights' ? 0.5 : 1));
  const kneels = -kneeling(isOnWater) * (1 - smoothstep(0, 1, load)) * (way === 'alights' ? smoothstep(0, 0.3, shareOf(after)) : 1);
  return {
    sinks: sprungTo({ ...sway.sinks, speed: sway.sinks.speed - (way === 'alights' ? 0 : gives.down * pushed) }, kneels, sinks, seconds),
    roll: sprungTo(sway.roll, tilt(-centre[0], leans.roll), tilts, seconds),
    pitch: sprungTo(sway.pitch, tilt(centre[2], leans.pitch), tilts, seconds),
    drifts: sprungToward({ ...sway.drifts, speed: add(sway.drifts.speed, away) }, NOWHERE, drifts, seconds),
  };
}

const QUIET = 0.002;
export const isCalm = ({ sway: { sinks, roll, pitch, drifts } }: Aboard): boolean => [sinks, roll, pitch].every(({ value, speed }) => Math.abs(value) < QUIET && Math.abs(speed) < QUIET * 8) && length(drifts.value) < QUIET;

export interface OnTheWay {
  readonly aboard: Aboard;
  readonly seat: Pose;
  readonly body: Reached;
}

export interface Meeting {
  readonly frame: Pose;
  readonly ride: Reached;
  readonly stands: BodyPose | null;
  readonly floorAt: (at: Vec3) => number;
}

export function boarded(before: Aboard, { frame, ride, stands, floorAt }: Meeting, moved: Vec3, seconds: number): OnTheWay {
  const aboard = { ...before, spent: before.spent + seconds, from: { ...before.from, pose: carriedPose(before.from.pose, { point: (at) => add(at, moved), direction: (way) => way }) } };
  const seat = seatUnder(frame, aboard);
  const share = shareOf(aboard);
  const onDeck = inTheWorld(ride, seat);
  const up = normalize(frame.at);
  const isOff = aboard.way === 'alights';
  const [from, to] = isOff ? [onDeck.pose, stands!] : [aboard.from.pose, onDeck.pose];
  const left = isOff ? onDeck.pose : aboard.left;
  const pose = hasArrived(aboard) ? to : aboard.way === 'climbs' ? climbed(aboard, seat, from, to, floorAt) : steppedAcross({ from, to, left, first: aboard.first, up, share, floorAt });
  const pressed = aboard.way === 'climbs' ? smoothstep(0, GETTING_ABOARD.takesUp, share) * pressingAboard(aboard.enters + (1 - aboard.enters) * share) : 0;
  const passed = isOff ? onDeck.hands : blendedHands(aboard.from.hands, onDeck.hands, weightAcross(share));
  const gripping = (side: Side) => blendedHand(passed[side], { shape: HAND_SHAPES.leaning, palm: scale(up, -1), held: 1 }, pressed);
  return { aboard: { ...aboard, sway: swayed(before, aboard, seat, pose, seconds) }, seat, body: { pose, hands: { L: gripping('L'), R: gripping('R') } } };
}

export const aboardThrough = (aboard: Aboard, passage: Passage): Aboard => ({ ...aboard, aside: passage.direction(aboard.aside), left: carriedPose(aboard.left, passage), from: { ...aboard.from, pose: carriedPose(aboard.from.pose, passage) } });
