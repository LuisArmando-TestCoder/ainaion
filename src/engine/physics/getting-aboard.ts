/** @central The way onto the hoverboard and down from it, as a motion of two bodies that bear on each other. `gettingOn` looks at the water and the height of the deck and picks the way: a step from the ground or out of shallow water, or a climb over the edge for whoever swims or wades deep. `gettingOff` is a step down to free ground beside the board. `boarded` carries either one on: the board kneels for it, gives under the first foot, tilts toward the weight on springs and drifts from the push, and the body follows anim/stepping-across.ts or, hold by hold, physics/borne-climb.ts from the pose it had to the pose of the ride, so neither ever jumps. */
import { CLIMBING_ABOARD, entersAt } from '../anim/climbing-aboard.ts';
import type { Reached } from '../anim/reaching.ts';
import { footAcross, steppedAcross, STEPPING_ACROSS, weightAcross } from '../anim/stepping-across.ts';
import { type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { blendedHands } from '../body/hands.ts';
import { type Sprung, sprungTo, sprungToward, type Weight, weightCentre } from '../mappings/rigging/index.ts';
import { foundIn, type Pose, riding as carriedOn } from '../math/pose.ts';
import { joined, turnAbout, turnToBasis } from '../math/quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/index.ts';
import { inTheWorld } from './boating.ts';
import { type BoardLoad, climbed, type Climbed, loadOnTheBoard } from './borne-climb.ts';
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
  presses: { metres: 0.07, tilts: 2.6 },
  carries: { spring: { rate: 5, damping: 0.6 }, tilts: 0.4 },
  takesUp: 0.27,
} as const;

interface Sway {
  readonly sinks: Sprung<number>;
  readonly roll: Sprung<number>;
  readonly pitch: Sprung<number>;
  readonly drifts: Sprung<Vec3>;
  readonly carries: Sprung<Vec3>;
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
const atRest = (sinks: number): Sway => ({ sinks: { value: sinks, speed: 0 }, roll: STILL, pitch: STILL, drifts: { value: NOWHERE, speed: NOWHERE }, carries: { value: [0, sinks, 0], speed: NOWHERE } });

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

const swungBy = (frame: Pose, [pitch, sinks, roll]: Vec3, drifts: Vec3): Pose => {
  const turned = carriedOn(frame, { at: NOWHERE, turn: joined(turnAbout([0, 0, 1], roll), turnAbout([1, 0, 0], pitch)), size: 1 });
  return { ...turned, at: add(add(turned.at, drifts), scale(normalize(frame.at), sinks)) };
};
const seatUnder = (frame: Pose, { sinks, roll, pitch, drifts }: Sway): Pose => swungBy(frame, [pitch.value, sinks.value, roll.value], drifts.value);
const carrierUnder = (frame: Pose, { carries: { value: [pitch, sinks, roll] }, drifts }: Sway): Pose => swungBy(frame, [pitch * GETTING_ABOARD.carries.tilts, sinks, roll * GETTING_ABOARD.carries.tilts], drifts.value);

interface Climbing {
  readonly lead: Side;
  readonly faces: Pose;
}

function climbingOver({ aside }: Aboard, seat: Pose): Climbing {
  const comesFrom = Math.sign(dot(aside, rotateByQuaternion(seat.turn, [1, 0, 0]))) || 1;
  return { lead: comesFrom > 0 ? 'R' : 'L', faces: { at: NOWHERE, turn: turnToBasis([0, 0, comesFrom], [0, 1, 0], [-comesFrom, 0, 0]), size: 1 } };
}

function climbedAboard(aboard: Aboard, { frame, floorAt }: Meeting, ride: Reached): Climbed {
  const share = shareOf(aboard);
  const { lead, faces } = climbingOver(aboard, frame);
  const reached = aboard.enters + (1 - aboard.enters) * share;
  const board = seatUnder(frame, aboard.sway);
  return climbed({ board, lead, reached, sinceStart: share, takes: smoothstep(0, GETTING_ABOARD.takesUp, share), spent: aboard.spent, deck: carriedOn(board, faces), carrier: carriedOn(carrierUnder(frame, aboard.sway), faces), from: aboard.from, ride, floorAt });
}

function loadOf(aboard: Aboard): number {
  const on = weightAcross(shareOf(aboard));
  return aboard.way === 'alights' ? 1 - on : Math.max(on, 0.12 * footAcross(shareOf(aboard), true));
}

function pressedDown({ sway, aside, ...aboard }: Aboard, seat: Pose, { whole, across, along, pull }: BoardLoad, seconds: number): Sway {
  const { sinks, tilts, drifts, presses, leans, carries } = GETTING_ABOARD;
  const reached = aboard.enters + (1 - aboard.enters) * shareOf({ sway, aside, ...aboard });
  const stays = 1 - smoothstep(CLIMBING_ABOARD.rises[0], CLIMBING_ABOARD.rises[1], reached);
  const tilt = (turning: number): number => Math.max(-leans.most, Math.min(leans.most, turning * presses.tilts)) * stays;
  const down = (-kneeling(aboard.isOnWater) - presses.metres * whole) * stays;
  return {
    sinks: sprungTo(sway.sinks, down, sinks, seconds),
    roll: sprungTo(sway.roll, tilt(-across), tilts, seconds),
    pitch: sprungTo(sway.pitch, tilt(along), tilts, seconds),
    drifts: sprungToward(sway.drifts, scale(rotateByQuaternion(seat.turn, pull), stays), drifts, seconds),
    carries: sprungToward(sway.carries, [sway.pitch.value, sway.sinks.value, sway.roll.value], carries.spring, seconds),
  };
}

function swayed(before: Aboard, after: Aboard, seat: Pose, pose: BodyPose, seconds: number): Sway {
  const { sinks, tilts, drifts, gives, leans } = GETTING_ABOARD;
  const { sway, isOnWater, aside, way } = after;
  const load = loadOf(after);
  const centre = weightCentre(WEIGHTS.map(([joint, share]): Weight => [foundIn(seat, pose[joint]), share]));
  const tilt = (offset: number, per: number): number => Math.max(-leans.most, Math.min(leans.most, offset * per * load * (1 - smoothstep(0.85, 1, shareOf(after)))));
  const touches = (isFirst: boolean): boolean => footAcross(shareOf(before), isFirst) < 0.97 && footAcross(shareOf(after), isFirst) >= 0.97;
  const pushed = touches(true) ? 1 : touches(false) ? 0.5 : 0;
  const softer = isOnWater ? gives.onWater : 1;
  const away = scale(normalize(tangentPart(aside, normalize(seat.at))), -gives.aside * softer * pushed * (way === 'alights' ? 0.5 : 1));
  const kneels = -kneeling(isOnWater) * (1 - smoothstep(0, 1, load)) * (way === 'alights' ? smoothstep(0, 0.3, shareOf(after)) : 1);
  return {
    ...sway,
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
  readonly level: number;
}

export function boarded(before: Aboard, meeting: Meeting, moved: Vec3, seconds: number): OnTheWay {
  const { frame, ride, stands, floorAt, level } = meeting;
  const aboard = { ...before, spent: before.spent + seconds, from: { ...before.from, pose: carriedPose(before.from.pose, { point: (at) => add(at, moved), direction: (way) => way }) } };
  const seat = seatUnder(frame, aboard.sway);
  const onDeck = inTheWorld(ride, seat);
  if (aboard.way === 'climbs') {
    const { body, bearers } = climbedAboard(aboard, meeting, onDeck);
    return { aboard: { ...aboard, sway: pressedDown(aboard, seat, loadOnTheBoard(body.pose, bearers, seat, level), seconds) }, seat, body: hasArrived(aboard) ? onDeck : body };
  }
  const share = shareOf(aboard);
  const isOff = aboard.way === 'alights';
  const [from, to] = isOff ? [onDeck.pose, stands!] : [aboard.from.pose, onDeck.pose];
  const left = isOff ? onDeck.pose : aboard.left;
  const pose = hasArrived(aboard) ? to : steppedAcross({ from, to, left, first: aboard.first, up: normalize(frame.at), share, floorAt });
  const hands = isOff ? onDeck.hands : blendedHands(aboard.from.hands, onDeck.hands, weightAcross(share));
  return { aboard: { ...aboard, sway: swayed(before, aboard, seat, pose, seconds) }, seat, body: { pose, hands } };
}

export const aboardThrough = (aboard: Aboard, passage: Passage): Aboard => ({ ...aboard, aside: passage.direction(aboard.aside), left: carriedPose(aboard.left, passage), from: { ...aboard.from, pose: carriedPose(aboard.from.pose, passage) } });
