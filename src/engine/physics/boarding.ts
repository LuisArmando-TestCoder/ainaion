/** @central The being and its hoverboard together. One number, `carried`, says where the board is when nobody rides it: 0 small on the belt at the left hip, 1 whole in the left hand, and everything between is the way from one to the other. `mount` lays it beside somebody who stands, wades or swims, who then gets on as physics/getting-aboard.ts tells, or right under the feet out of a fall or a flight, with whatever speed the being has, and physics/hover-ride.ts moves it from there; `stepOff` lets it slow down and steps down beside it, or leaves at once high in the air. Whoever `bails` loses it, and physics/board-homing.ts brings it back. Tricks turn the rider about their own middle, so the board swings out beneath them, and a flip turns the board alone. What the ride feels is told to anim/riding-poses.ts, the joint springs take the jolts, and both hands stay free for whatever else is carried. The body keeps its own facing when the board turns half round in the air, so a landing the other way is the same stance with the other foot ahead. */
import { waterLevelAt } from './water-over.ts';
import type { OnItsCarrier } from './on-its-carrier.ts';
import { carriedTurning } from './gateway.ts';
import { armOf, type ArmHolds, turnedToward, withArmsHolding } from '../anim/holding.ts';
import { armDirection, type ArmPoise, armPoise, steppedPoise, withArmToward } from '../anim/free-arm.ts';
import { compressed, type JointSprings, RELAXED, stepJointSprings } from '../anim/joint-springs.ts';
import { BOARD_TRICK_NAMES, BOARD_TRICKS, type BoardTrickName, trickAt } from '../anim/board-tricks.ts';
import type { Reached } from '../anim/reaching.ts';
import { angularMomentum, massCentre, turningInertia } from '../body/mass-centre.ts';
import { grabPlace, GRABS, type GrabName, type Pull, type RideFeel, ridingPose, type TrickName } from '../anim/riding-poses.ts';
import { JOINTS, type BodyPose, type Side, sideSign } from '../body/anatomy.ts';
import { mixedTurns } from '../body/arm-joints.ts';
import { carryingShape } from '../body/book-grip.ts';
import { blendedShape, EASY_HANDS, HAND_SHAPES, type HandsPose, heldLoose } from '../body/hands.ts';
import { frameOf } from '../body/frames.ts';
import { blendedBodily } from '../body/pose-blend.ts';
import { enforceWithTurningHips, type MutablePose } from '../body/joint-limits.ts';
import { placedBy, type Pose, poseBetween, riding as carriedOn } from '../math/pose.ts';
import { blendedTurn, joined, NO_TURN, turnAbout, turnToBasis } from '../math/quaternion.ts';
import { type SpinShape, type Sprung, sprungTo, sprungToward, type Support, type Weight, windings } from '../mappings/rigging/index.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { BOARD_ROW, BOARD_ROW_FLOATS, HOVERBOARD } from '../world/hoverboard.ts';
import { inTheWorld } from './boating.ts';
import { calledHome, driven, fliesFrom, type Homing, placeOf, thrownOff, BOARD_HOMING } from './board-homing.ts';
import { parkingSpot, type Rider } from './board-parking.ts';
import { type Aboard, aboardThrough, type WayAboard, boardComes, boarded, gettingOff, gettingOn, hasArrived, isCalm, isGoofy, listensFrom, standsAside } from './getting-aboard.ts';
import { crossings, runningOff, STIRRED_WATER, type Stir } from './stirred-water.ts';
import { worldTarget } from './posture.ts';
import { UNDER_THE_FEET } from './board-body.ts';
import { BOARD_CARRIED, boardAtTheHip, boardInHand } from './board-in-hand.ts';
import { BOOK_ARMS, carryingTurns } from './book-carrying.ts';
import { ACCEPTS, handOf, NO_HANDS } from './carrying.ts';
import type { GliderRod } from './gliding.ts';
import { holdUnder } from './board-grip.ts';
import { HOVER, OPEN_SHAPE, isOffTheField, NO_RIDER_ASK, paceShare, type RideLand, type RiderAsk, type RideState, setOff, stepRide, swungOut, slipOf } from './hover-ride.ts';
import { createRigidBodies, type Embodied } from './rigid-bodies.ts';
import { isDown } from './landing.ts';
import { floorAlong, RIDE_ROOM, roofOver } from './ride-room.ts';
import { floorUnder, solidIn } from './surface.ts';
import { GRAVITY } from '../gravity/pull.ts';
import { gravityOf, swimming, type Ground, type WalkerState } from './walker.ts';

export const ON_THE_BOARD = {
  drawSeconds: 0.8,
  hurries: 2.4,
  hipReached: 0.42,
  grows: [0.3, 0.9],
  lays: 0.5,
  setsOffAbove: 0.06,
  leavesBelow: 2.5,
  standsBelow: 0.35,
  leavesAloft: 5,
  launches: { above: 1.5, after: 0.3 },
  follows: 13,
  tricksIn: 0.3,
  tucks: { from: 0.2, in: 0.5, out: 0.3, opensBelow: 1.1 },
  weight: { share: 0.06, reach: 0.27 },
  poise: { rate: 9, damping: 1.05 },
  sways: { rate: 5, damping: 1.05, most: 0.14 },
  grabsFrom: 0.15,
  leansIn: 0.3,
  weighs: 0.8,
  poolsWithin: 12,
  mountsWithin: 2.6,
  pulls: { strongest: 12, follows: 9 },
  presses: { spring: { rate: 9, damping: 0.3 }, perSpeed: 0.13 },
  shades: 0.09,
  hopsOff: 1.1,
  deckFollows: 11,
  number: 7,
} as const;

export type BoardStage = 'none' | 'belt' | 'hand' | 'moving' | 'riding' | 'away';

export interface BoardRide extends Reached {
  readonly walker: WalkerState;
  readonly hasLeft: boolean;
  readonly aboard: WayAboard | null;
  readonly isOnWater: boolean;
  readonly stirs: readonly Stir[];
  readonly looks: number;
  readonly isLaunching: boolean;
  readonly struck: number;
  readonly landed: number;
  readonly bailedFrom: Vec3 | null;
  readonly effort: number;
}

export interface RidingNow {
  readonly speed: number;
  readonly pace: number;
  readonly isAloft: boolean;
  readonly clearance: number;
  readonly lean: number;
  readonly slip: number;
  readonly sliding: number;
  readonly surging: number;
  readonly charge: number;
  readonly trick: TrickName | null;
  readonly flies: BoardTrickName | null;
  readonly velocity: Vec3;
  readonly turned: Vec3;
}

export interface Boarding extends Embodied, OnItsCarrier {
  readonly stage: () => BoardStage;
  readonly carried: () => number;
  readonly isRiding: () => boolean;
  readonly isShown: () => boolean;
  readonly now: () => RidingNow | null;
  readonly claims: () => readonly Side[];
  readonly give: () => void;
  readonly turnHand: () => boolean;
  readonly putAway: () => void;
  readonly mount: (walker: WalkerState, body: BodyPose, standing?: Standing) => boolean;
  readonly isGettingOn: () => boolean;
  readonly stepOff: () => boolean;
  readonly waits: () => boolean;
  readonly keepsForLanding: () => void;
  readonly forget: () => void;
  readonly recall: () => void;
  readonly drive: (rider: Rider, ground: Ground, seconds: number) => void;
  readonly isBeside: () => boolean;
  readonly ride: (walker: WalkerState, ask: RiderAsk, ground: Ground, busy: Readonly<Record<Side, boolean>>, seconds: number) => BoardRide;
  readonly hold: (body: Reached, walker: WalkerState, seconds: number) => Reached;
  readonly hang: (body: BodyPose) => void;
  readonly hide: () => void;
  readonly placed: () => Pose;
  readonly pack: (out: Float32Array) => Float32Array;
  readonly rods: () => readonly GliderRod[];
}

interface Standing {
  readonly hands: HandsPose;
  readonly ground: Ground;
}

interface Riding {
  readonly state: RideState;
  readonly springs: JointSprings;
  readonly shown: BodyPose | null;
  readonly seconds: number;
  readonly isLeaving: boolean;
  readonly trick: TrickName | null;
  readonly tricking: number;
  readonly tucking: number;
  readonly poise: ArmPoise | null;
  readonly sways: Sprung<Vec3>;
  readonly braking: number;
  readonly pulls: Pull;
  readonly pressed: Sprung<number>;
  readonly from: Pose;
  readonly stood: Vec3;
  readonly deck: Pose;
  readonly aboard: Aboard | null;
  readonly shape: SpinShape;
  readonly last: BodyPose | null;
  readonly soakedFor: number | null;
}

interface BoardState {
  readonly away: Homing | null;
  readonly isOwned: boolean;
  readonly isHidden: boolean;
  readonly carried: number;
  readonly wish: number;
  readonly isHurried: boolean;
  readonly waits: boolean;
  readonly placed: Pose;
  readonly arms: ArmHolds;
  readonly riding: Riding | null;
  readonly settling: { readonly from: Pose; readonly stood: Vec3; readonly spent: number } | null;
}

const NO_HOLDS: ArmHolds = { L: null, R: null };
const STEPS_FROM = { rings: [0.6, 0.78, 0.95], reach: 1 } as const;
const STANDS_BESIDE = { out: 0.52, sameHeight: 0.5, deepest: 0.45 } as const;
const HAND = ACCEPTS.board.alone;
const LEADS: Side = 'L';
const OTHER: Readonly<Record<Side, Side>> = { L: 'R', R: 'L' };
const AT_ORIGIN: Pose = { at: [0, 0, 0], turn: [0, 0, 0, 1], size: 1 };
const SET_OFF: Omit<Riding, 'state' | 'from' | 'stood' | 'aboard' | 'last' | 'soakedFor'> = { springs: RELAXED, shown: null, seconds: 0, isLeaving: false, trick: null, tricking: 0, tucking: 0, poise: null, sways: { value: [0, 0, 0], speed: [0, 0, 0] }, braking: 0, pulls: { left: 0, ahead: 0 }, pressed: { value: 0, speed: 0 }, deck: AT_ORIGIN, shape: OPEN_SHAPE };
const NO_BOARD: BoardState = { away: null, isOwned: false, isHidden: false, carried: 0, wish: 0, isHurried: false, waits: false, placed: AT_ORIGIN, arms: NO_HOLDS, riding: null, settling: null };

const UP: Vec3 = [0, 1, 0];
const NOWHERE: Vec3 = [0, 0, 0];
const PLANKS: Weight = [[0, -0.05, 0], ON_THE_BOARD.weight.share];
const OVER_THE_BOARD: Support = { over: [0, 0, 0], up: UP };

function freeArmOf({ trick, alsoGrabs, lead, busy }: RideFeel): Side | null {
  if (trick === null || !(trick in GRABS) || alsoGrabs) return null;
  const free = OTHER[grabPlace(trick as GrabName, lead, UNDER_THE_FEET).side];
  return busy[free] ? null : free;
}

const toward = (value: number, goal: number, most: number): number => value + Math.max(-most, Math.min(most, goal - value));
const isBusy = (walker: WalkerState): boolean => swimming(walker) || walker.ledge !== null || walker.hold !== null || isDown(walker.landing);
const HALF_ROUND = turnAbout([0, 1, 0], Math.PI);
const turnedRound = (pose: BodyPose): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, [-pose[joint][0], pose[joint][1], -pose[joint][2]]])) as unknown as BodyPose;

export function trickOf({ crouches, slides, steer, throttle }: RiderAsk): TrickName | null {
  if (slides && crouches) return 'spread';
  if (crouches) return steer !== 0 || throttle !== 0 ? 'folded' : null;
  if (!slides) return null;
  if (throttle !== 0) return throttle > 0 ? 'prow' : 'stern';
  return steer === 0 ? 'toeward' : steer > 0 ? 'crossed' : 'heelward';
}

export function rideLandOf(ground: Ground, at: Vec3): RideLand {
  const up = normalize(at);
  const isOutside = ground.isOpenAir?.(at) !== false;
  const flows = ground.flowAt?.(at);
  const level = waterLevelAt(ground, at);
  const nearby = Math.cos(ON_THE_BOARD.poolsWithin / length(at));
  const isSea = isOutside && !flows;
  const isWater = level > floorUnder(ground, up);
  const isSolid = solidIn(ground);
  const floorInside = (direction: Vec3, near: number | undefined): number => {
    if (near !== undefined) return floorAlong(isSolid, direction, near);
    const charted = floorUnder(ground, direction);
    return charted < length(at) + RIDE_ROOM.eye ? charted : floorAlong(isSolid, direction, length(at) - RIDE_ROOM.eye);
  };
  return {
    gravity: gravityOf(ground, at),
    holds: holdUnder(ground, up, isWater),
    isWater,
    isSolid,
    heightAt: (direction, near) => {
      const floor = isOutside ? floorUnder(ground, direction) : floorInside(direction, near);
      return level > floor && (isSea || dot(direction, up) > nearby) ? level : floor;
    },
    ...(!isOutside && { roomOver: (floor: Vec3, most: number) => roofOver(isSolid, floor, most) }),
    ...(ground.wood && { isTrunk: ground.wood.holds }),
  };
}

const depthAt = (ground: Ground, at: Vec3): number => Math.max(0, waterLevelAt(ground, at) - floorUnder(ground, normalize(at)));

function spotToStepFrom(walker: WalkerState, from: Pose, ground: Ground): Pose | null {
  if (!walker.grounded && !swimming(walker)) return null;
  return parkingSpot(from.at, { at: walker.position, forward: walker.forward, isDown: false }, rideLandOf(ground, walker.position), STEPS_FROM);
}

export function velocityOf(walker: WalkerState): Vec3 {
  return add(scale(walker.forward, walker.speed), scale(normalize(walker.position), -walker.fallSpeed));
}

function walkerOn(walker: WalkerState, { at, velocity, way, airFor }: RideState): WalkerState {
  const up = normalize(at);
  return {
    ...walker, position: at, forward: normalize(tangentPart(way, up)), speed: length(tangentPart(velocity, up)), fallSpeed: -dot(velocity, up), pitch: 0, blocked: false, grounded: !isOffTheField({ airFor }),
    slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, air: 0, airJumps: 0, jumpHeld: true, feat: 'none', featProgress: 0, ledge: null, hold: null, landing: null,
  };
}

function standingAt(walker: WalkerState, at: Vec3, ground: Ground): WalkerState {
  const up = normalize(at);
  return { ...walker, position: scale(up, ground.under(up).radius), forward: normalize(tangentPart(walker.forward, up)), speed: 0, fallSpeed: 0, grounded: true };
}

function footingBeside(walker: WalkerState, { at, nose }: RideState, ground: Ground, land: RideLand): Vec3 | null {
  const { out, sameHeight, deepest } = STANDS_BESIDE;
  const up = normalize(at);
  const right = normalize(cross(up, nose));
  const places = [scale(right, -1), right].map((way) => standingAt(walker, add(at, scale(way, out)), ground).position);
  const level = length(at) - HOVER.hangs.still;
  return places.find((place) => Math.abs(length(place) - level) < sameHeight && depthAt(ground, place) < deepest && !land.isSolid?.(add(place, scale(up, 0.5))) && !land.isSolid?.(add(place, scale(up, 1.2)))) ?? null;
}

const aroundOwnLength = ({ winding: { momentum: [nods, spins, tilts] } }: RideState): number => Math.abs(spins) / Math.max(1e-6, Math.abs(spins) + 0.35 * Math.hypot(nods, tilts));

function isSpinningFreely(state: RideState): boolean {
  const { from, opensBelow } = ON_THE_BOARD.tucks;
  const isFalling = dot(state.velocity, state.at) < 0 && state.clearance < opensBelow;
  return isOffTheField(state) && !isFalling && state.trick === null && Math.hypot(...state.winding.momentum) > from * OPEN_SHAPE.inertia[1] * HOVER.air.spins;
}

function tuckedBy(tucking: number, state: RideState, seconds: number): number {
  const { in: closes, out } = ON_THE_BOARD.tucks;
  const isSpinning = isSpinningFreely(state);
  return toward(tucking, isSpinning ? 1 : 0, seconds / (isSpinning ? closes : out));
}

function edgeInASpin({ winding: { momentum: [nods, spins, tilts] }, isSwitch }: RideState, busy: Readonly<Record<Side, boolean>>): GrabName | null {
  const chest = sideSign(isSwitch ? OTHER[LEADS] : LEADS);
  const isAroundItself = Math.abs(spins) > Math.hypot(nods, tilts);
  const opensUp = isAroundItself ? spins * chest < 0 : nods >= 0;
  const edges: readonly GrabName[] = opensUp ? ['toeward', 'heelward'] : ['heelward', 'toeward'];
  const lead = isSwitch ? OTHER[LEADS] : LEADS;
  return edges.find((edge) => !busy[grabPlace(edge, lead, UNDER_THE_FEET).side]) ?? null;
}

function shapeOf(before: BodyPose, after: BodyPose, isSwitch: boolean, seconds: number): SpinShape {
  const { share, reach } = ON_THE_BOARD.weight;
  const under = length(massCentre(after)) ** 2 * share;
  const plank = share * reach * reach;
  const [nods, spins, tilts] = angularMomentum(before, after, seconds);
  const ahead = isSwitch ? -1 : 1;
  return { inertia: [turningInertia(after, [1, 0, 0]) + under + plank, turningInertia(after, [0, 1, 0]) + plank, turningInertia(after, [0, 0, 1]) + under], whirl: [nods * ahead, spins, tilts * ahead] };
}

function lookingAlong(body: BodyPose, { position, forward }: WalkerState): number {
  const up = normalize(position);
  const faces = normalize(tangentPart(frameOf(body, 'chest').forward, up));
  return Math.atan2(dot(cross(faces, forward), up), dot(faces, forward));
}

const boardTurn = (up: Vec3, nose: Vec3): Pose['turn'] => turnToBasis(cross(up, nose), up, nose);
function pulledBy({ pulls, state: before }: Pick<Riding, 'pulls' | 'state'>, state: RideState, seconds: number): Pull {
  const { strongest, follows } = ON_THE_BOARD.pulls;
  const gained = scale(sub(state.velocity, before.velocity), 1 / Math.max(seconds, 1e-3));
  const along = tangentPart(state.nose, state.normal);
  const ahead = normalize(length(along) > 1e-3 ? along : state.way);
  const [felt, left] = [dot(gained, ahead), dot(gained, cross(state.normal, ahead))];
  const share = isOffTheField(state) ? 0 : Math.min(1, strongest / Math.max(1e-6, Math.hypot(felt, left)));
  const catches = 1 - Math.exp(-follows * seconds);
  return { left: pulls.left + (left * share - pulls.left) * catches, ahead: pulls.ahead + (felt * share - pulls.ahead) * catches };
}

function pressedBy({ pressed, state: before }: Pick<Riding, 'pressed' | 'state'>, state: RideState, seconds: number): Sprung<number> {
  const { spring, perSpeed } = ON_THE_BOARD.presses;
  const stopped = dot(sub(state.velocity, before.velocity), state.normal);
  return sprungTo({ ...pressed, speed: pressed.speed + stopped * perSpeed * spring.rate }, 0, spring, seconds);
}

function pullShown({ left, ahead }: Pull): Pull {
  const pull = Math.hypot(left, ahead);
  const share = pull > 1e-6 ? smoothstep(0, ON_THE_BOARD.pulls.strongest, pull) / pull : 0;
  return { left: left * share, ahead: ahead * share };
}

const bodyFrame = (state: RideState): Pose => ({ at: add(state.at, swungOut(state)), turn: boardTurn(state.up, scale(state.nose, state.isSwitch ? -1 : 1)), size: 1 });
const movedBy = (pose: Pose, by: Vec3): Pose => ({ ...pose, at: add(pose.at, by) });

export const tricksFor = (busy: Readonly<Record<Side, boolean>>): readonly BoardTrickName[] => {
  if (busy.L && busy.R) return [];
  return busy.L || busy.R ? BOARD_TRICK_NAMES.filter((name) => BOARD_TRICKS[name].grabs.length === 0) : BOARD_TRICK_NAMES;
};

function deckUnder(before: Pose, { trick, isDeckTurned }: RideState, seconds: number): Pose {
  const follows = 1 - Math.exp(-ON_THE_BOARD.deckFollows * seconds);
  const wholly = isDeckTurned ? HALF_ROUND : NO_TURN;
  const moment = trick && trickAt(trick.name, trick.share, trick.lead);
  const turn = moment ? joined(moment.deck, wholly) : blendedTurn([before.turn, wholly], [1 - follows, follows]);
  const gap = -(moment?.gap ?? 0);
  return { at: [0, moment ? gap : before.at[1] * (1 - follows), 0], turn, size: 1 };
}

export function createBoarding(): Boarding {
  let rigid = createRigidBodies();
  let own = NO_BOARD;
  const change = (next: Partial<BoardState>): void => {
    own = { ...own, ...next };
  };
  const goFor = (wish: number, isHurried: boolean): void => change({ wish, isHurried });

  let lastSeen: { readonly rider: Rider; readonly land: RideLand } = { rider: { at: [0, 0, 1], forward: [0, 1, 0], isDown: false }, land: { gravity: GRAVITY, heightAt: () => 0 } };
  const isNear = (): boolean => own.away !== null && own.away.stage !== 'thrown' && distanceBetween(own.placed.at, lastSeen.rider.at) < ON_THE_BOARD.mountsWithin;
  const fetched = (): void => {
    if (own.away?.stage === 'thrown') rigid.remove(own.away.body);
    change({ away: null, settling: { from: own.placed, stood: lastSeen.rider.at, spent: 0 } });
  };
  const grabbedNow = ({ trick }: RideState): TrickName | null => {
    if (!trick) return null;
    const { holds, grabs } = trickAt(trick.name, trick.share, trick.lead);
    return holds > 0.02 ? (grabs[0] ?? null) : null;
  };

  const pushedIn = (before: Riding, state: RideState, ask: RiderAsk, seconds: number): Pick<Riding, 'braking' | 'pulls' | 'pressed'> => {
    const speed = length(state.velocity);
    const most = seconds / ON_THE_BOARD.leansIn;
    return { braking: toward(before.braking, ask.throttle < 0 && speed > 1 ? 1 : 0, most), pulls: pulledBy(before, state, seconds), pressed: pressedBy(before, state, seconds) };
  };

  const feelOf = (ride: Riding, state: RideState, land: RideLand, busy: RideFeel['busy']): RideFeel => {
    const speed = length(state.velocity);
    const isAloft = isOffTheField(state);
    const drawnIn = smoothstep(0, 1, ride.tucking);
    const aroundItself = aroundOwnLength(state);
    const moment = state.trick && trickAt(state.trick.name, state.trick.share, state.trick.lead);
    return {
      plank: UNDER_THE_FEET,
      lead: state.isSwitch ? OTHER[LEADS] : LEADS,
      pace: paceShare(speed) * 1.6,
      lean: -state.lean,
      sliding: state.sliding,
      crouch: state.crouch,
      aloft: isAloft ? smoothstep(0, 0.25, state.airFor) : 0,
      falling: isAloft ? smoothstep(1, 5, -dot(state.velocity, normalize(state.at))) * (1 - smoothstep(1.5, 7, state.clearance)) : 0,
      spinning: drawnIn * aroundItself,
      braking: smoothstep(0, 1, ride.braking),
      pull: pullShown(ride.pulls),
      pressed: ride.pressed.value,
      clearance: Math.max(0.1, length(state.at) - land.heightAt(normalize(state.at))),
      wobble: state.wobble,
      seconds: ride.seconds,
      trick: ride.trick,
      tricking: smoothstep(0, 1, ride.tricking),
      folds: Math.max(moment?.folds ?? 0, drawnIn * (1 - aroundItself)),
      windings: windings(state.winding),
      gesture: moment?.gesture ?? null,
      sways: ride.sways.value,
      alsoGrabs: moment?.grabs[1] ?? null,
      busy,
    };
  };

  const posed = (ride: Riding, feel: RideFeel, isSwitch: boolean, seconds: number): Pick<Riding, 'poise' | 'sways'> & { readonly shown: BodyPose } => {
    const ridden = compressed(ridingPose(feel), ride.springs, { share: 1, onFeet: 1 - feel.aloft, freeArms: 1 - feel.tricking, doHipsTurn: true });
    const free = freeArmOf(feel);
    const wanted = free && armPoise(ridden, free, [PLANKS], OVER_THE_BOARD);
    const before = free && (ride.poise?.side === free ? ride.poise : { side: free, toward: armDirection(ridden, free), speed: 0 });
    const poise = wanted && before && steppedPoise(before, wanted.toward, ON_THE_BOARD.poise, seconds);
    const { most, ...springy } = ON_THE_BOARD.sways;
    const comesOver = wanted ? sub(ride.sways.value, wanted.left) : NOWHERE;
    const sways = sprungToward(ride.sways, scale(comesOver, Math.min(1, most / Math.max(most, length(comesOver)))), springy, seconds);
    const goal = poise ? withArmToward(ridden, poise, feel.tricking * feel.aloft) : ridden;
    const faced = isSwitch ? turnedRound(goal) : goal;
    const shown = { ...(ride.shown ? blendedBodily(ride.shown, faced, 1 - Math.exp(-ON_THE_BOARD.follows * seconds)) : faced) } as MutablePose;
    enforceWithTurningHips(shown);
    return { shown, poise, sways };
  };

  const handsOn = ({ trick, tricking }: Riding, lead: Side, busy: RideFeel['busy']): Reached['hands'] => {
    const open = heldLoose(blendedShape(HAND_SHAPES.easy, HAND_SHAPES.open, 0.5));
    if (!trick || !(trick in GRABS)) return { L: open, R: open };
    const { side } = grabPlace(trick as GrabName, lead, UNDER_THE_FEET);
    return busy[side] ? { L: open, R: open } : { L: open, R: open, [side]: heldLoose(blendedShape(HAND_SHAPES.open, HAND_SHAPES.running, tricking)) };
  };

  return {
    enter: (shared) => {
      rigid = shared;
    },
    stage: () => {
      if (!own.isOwned) return 'none';
      if (own.riding) return 'riding';
      if (own.away) return 'away';
      if (own.carried !== own.wish) return 'moving';
      return own.carried === 1 ? 'hand' : 'belt';
    },
    carried: () => own.carried,
    isRiding: () => own.riding !== null,
    isShown: () => own.isOwned && !own.isHidden,
    now: () => {
      const { riding } = own;
      if (!riding) return null;
      const { state, trick, tricking } = riding;
      const speed = length(state.velocity);
      return { speed, pace: paceShare(speed), isAloft: isOffTheField(state), clearance: state.clearance, lean: state.lean, slip: slipOf(state), sliding: state.sliding, surging: state.surging, charge: state.charge, trick: tricking > 0 ? trick : null, flies: state.trick?.name ?? null, velocity: state.velocity, turned: state.turned };
    },
    claims: () => (own.isOwned && !own.riding && own.wish > 0 ? handOf('board') : NO_HANDS),
    give: () => change({ isOwned: true }),
    turnHand: () => {
      if (!own.isOwned || own.riding) return false;
      if (own.away) fetched();
      goFor(own.wish > 0 ? 0 : 1, false);
      return true;
    },
    putAway: () => {
      if (own.wish > 0) goFor(0, true);
    },
    mount: (walker, body, standing) => {
      if (!own.isOwned || own.riding) return false;
      if (own.away && !isNear()) {
        change({ away: calledHome(own.away, rigid, lastSeen.rider) });
        return false;
      }
      const from = own.carried > 0 || own.away ? own.placed : boardAtTheHip(body);
      const stood = walker.position;
      const velocity = velocityOf(walker);
      const under = add(stood, scale(normalize(stood), ON_THE_BOARD.setsOffAbove));
      const spot = standing && spotToStepFrom(walker, from, standing.ground);
      const state = setOff(spot ? spot.at : under, walker.forward, velocity);
      const begun = { body: { pose: body, hands: standing?.hands ?? EASY_HANDS }, stood, speed: length(velocity), isSwimming: swimming(walker), depth: standing ? depthAt(standing.ground, stood) : 0 };
      const frame = bodyFrame(state);
      const aboard = spot ? gettingOn(begun, from, frame) : null;
      const isSwitch = aboard?.way === 'climbs' && isGoofy(stood, frame);
      change({ riding: { ...SET_OFF, state: { ...state, isSwitch }, from, stood: spot ? state.at : stood, aboard, last: aboard && body, soakedFor: begun.isSwimming ? 0 : null }, away: null, arms: NO_HOLDS, carried: 0, wish: 0, waits: false, settling: null });
      return true;
    },
    isGettingOn: () => (own.riding?.aboard ?? null) !== null,
    stepOff: () => {
      if (!own.riding || (own.riding.aboard && !hasArrived(own.riding.aboard))) return false;
      change({ riding: { ...own.riding, isLeaving: !own.riding.isLeaving } });
      return true;
    },
    waits: () => own.waits,
    keepsForLanding: () => change({ waits: true }),
    forget: () => change({ waits: false }),
    recall: () => {
      if (own.away) fetched();
    },
    drive: (rider, ground, seconds) => {
      if (!own.away) return;
      const land = rideLandOf(ground, own.placed.at);
      lastSeen = { rider, land };
      const away = driven(own.away, rigid, rider, land, seconds);
      change({ away, placed: placeOf(away, rigid, rider) });
      if (away.stage === 'waiting' && away.spent > BOARD_HOMING.waitsFor) fetched();
    },
    isBeside: () => own.away !== null && isNear(),
    ride: (walker, asked, ground, busy, seconds) => {
      const before = own.riding!;
      const land = rideLandOf(ground, before.state.at);
      const isBusyBoarding = before.aboard !== null && !hasArrived(before.aboard) && !listensFrom(before.aboard);
      const slowsDown = length(before.state.velocity) > ON_THE_BOARD.standsBelow ? -1 : 0;
      const ask: RiderAsk = before.isLeaving ? { ...NO_RIDER_ASK, steer: before.aboard ? 0 : asked.steer, throttle: before.aboard ? slowsDown : -1 } : isBusyBoarding ? NO_RIDER_ASK : { ...asked, tricks: tricksFor(busy), shape: before.shape };
      const { state, struck, landed, bails } = stepRide(before.state, ask, land, seconds);
      const isAloft = isOffTheField(state);
      const asksFor = trickOf(ask);
      const takesAnEdge = (asksFor === null || asksFor === 'folded') && isSpinningFreely(state) && before.tucking > ON_THE_BOARD.grabsFrom;
      const edge = takesAnEdge ? (before.trick && before.trick in GRABS ? before.trick : edgeInASpin(state, busy)) : null;
      const wanted = isAloft ? (grabbedNow(state) ?? edge ?? asksFor) : null;
      const isSame = wanted === before.trick;
      const tricking = toward(before.tricking, wanted && isSame ? 1 : 0, seconds / ON_THE_BOARD.tricksIn);
      const trick = tricking > 0 ? before.trick : wanted;
      const springs = stepJointSprings(before.springs, Math.max(0, state.load - 1) * ON_THE_BOARD.weighs, seconds);
      const ride: Riding = { ...before, state, springs, trick, tricking, deck: deckUnder(before.deck, state, seconds), ...pushedIn(before, state, ask, seconds), seconds: before.seconds + seconds, tucking: tuckedBy(before.tucking, state, seconds) };
      const feel = feelOf(ride, state, land, busy);
      const { shown, poise, sways } = posed(ride, feel, state.isSwitch, seconds);
      const next = walkerOn(walker, state);
      const ridden: Reached = { pose: shown, hands: handsOn(ride, feel.lead, busy) };
      const leaves = before.isLeaving && !before.aboard && !isAloft && length(state.velocity) < ON_THE_BOARD.leavesBelow ? footingBeside(next, state, ground, land) : null;
      const starting = leaves ? gettingOff(inTheWorld(ridden, bodyFrame(state)), leaves, bodyFrame(state), length(state.velocity), land.isWater === true) : before.aboard;
      const stood = starting && add(state.at, starting.aside);
      const level = waterLevelAt(ground, state.at);
      const met = starting && boarded(starting, { frame: bodyFrame(state), ride: ridden, stands: starting.way === 'alights' ? worldTarget(standingAt(next, stood!, ground), ground) : null, floorAt: (at) => floorUnder(ground, normalize(at)), level }, sub(state.at, before.state.at), seconds);
      const aboard = met && (hasArrived(met.aboard) && isCalm(met.aboard) ? null : met.aboard);
      const seat = met ? met.seat : bodyFrame(state);
      const hasAlighted = met?.aboard.way === 'alights' && hasArrived(met.aboard);
      const lays = before.aboard ? boardComes(before.aboard) : smoothstep(0, ON_THE_BOARD.lays, ride.seconds);
      const frame = carriedOn(seat, ride.deck);
      const placed = lays < 1 ? poseBetween(movedBy(before.from, sub(state.at, before.stood)), frame, lays) : frame;
      const speed = length(state.velocity);
      const isHigh = isAloft && state.clearance > ON_THE_BOARD.leavesAloft;
      const hasLeft = before.isLeaving && (isHigh || hasAlighted || (!isAloft && !met && speed < ON_THE_BOARD.leavesBelow));
      const stands = met && !hasArrived(met.aboard) ? { ...next, position: add(state.at, scale(met.aboard.aside, standsAside(met.aboard))) } : next;
      const leftAt = hasAlighted ? standingAt(next, stood!, ground) : null;
      const isLaunching = isAloft && state.airFor > ON_THE_BOARD.launches.after && state.clearance > ON_THE_BOARD.launches.above;
      const body = met ? met.body : inTheWorld(ridden, bodyFrame(state));
      const stirs = land.isWater !== true ? [] : [...(met && before.last ? crossings(before.last, body.pose, level, seconds) : []), ...(before.soakedFor !== null ? runningOff(body.pose, level, before.soakedFor, seconds) : [])];
      const wetness: Pick<Riding, 'last' | 'soakedFor'> = { last: met && body.pose, soakedFor: before.soakedFor === null || before.soakedFor > STIRRED_WATER.runsOff.lasts ? null : before.soakedFor + seconds };
      if (bails) change({ isHidden: false, placed, riding: null, away: thrownOff(rigid, frame, state.velocity, before.state.spin) });
      else change({ isHidden: false, placed, riding: hasLeft ? null : { ...ride, ...wetness, poise, sways, shape: shapeOf(before.shown ?? shown, shown, state.isSwitch, seconds), shown, aboard }, ...(hasLeft && { settling: { from: frame, stood: (leftAt ?? next).position, spent: 0 } }) });
      return { ...body, aboard: met?.aboard.way ?? null, isOnWater: land.isWater === true, stirs, walker: leftAt ?? (hasLeft && !isHigh ? { ...next, grounded: false, fallSpeed: -ON_THE_BOARD.hopsOff } : stands), hasLeft, looks: lookingAlong(body.pose, next) * (1 - feel.spinning * feel.aloft), isLaunching: isLaunching && !met, struck, landed, bailedFrom: bails ? state.at : null, effort: 0.1 + 0.25 * state.crouch + 0.2 * Math.min(1, Math.abs(state.lean)) + 0.15 * state.sliding };
    },
    hold: (body, walker, seconds) => {
      if (!own.isOwned) return body;
      change({ isHidden: false });
      if (own.away) return body;
      if (isBusy(walker) && own.wish > 0) goFor(0, true);
      const { hipReached, drawSeconds, hurries, grows, lays } = ON_THE_BOARD;
      const carried = toward(own.carried, own.wish, (seconds / drawSeconds) * (own.isHurried ? hurries : 1));
      const within = (from: number, to: number): number => smoothstep(from, to, carried);
      let held = body;
      let placed = boardAtTheHip(body.pose);
      let arms = NO_HOLDS;
      if (carried > 0) {
        const carrying = carryingTurns(body, walker.speed, HAND);
        const wanted = mixedTurns(BOOK_ARMS.atTheHip, carrying, within(hipReached, 1));
        const last = own.arms[HAND];
        arms = { ...NO_HOLDS, [HAND]: { turns: last ? turnedToward(last.turns, wanted, seconds) : wanted, share: within(0, hipReached), shape: carryingShape(HOVERBOARD.thick), opens: 0 } };
        held = withArmsHolding(body, arms);
        const size = BOARD_CARRIED.stowed + (1 - BOARD_CARRIED.stowed) * within(...grows);
        placed = poseBetween(placed, boardInHand(armOf(body.pose, HAND, arms[HAND]!.turns), size), within(hipReached * 0.7, hipReached * 1.6));
      }
      const { settling } = own;
      const spent = settling ? settling.spent + seconds / lays : 1;
      if (settling && spent < 1) placed = poseBetween(movedBy(settling.from, sub(walker.position, settling.stood)), placed, smoothstep(0, 1, spent));
      change({ carried, arms, placed, settling: settling && spent < 1 ? { ...settling, spent } : null });
      return held;
    },
    hang: (body) => {
      if (!own.away) change({ carried: 0, wish: 0, arms: NO_HOLDS, riding: null, settling: null, isHidden: false, placed: boardAtTheHip(body) });
    },
    hide: () => change({ isHidden: true }),
    carry: (passage) => {
      const through = ({ at, turn, size }: Pose): Pose => ({ at: passage.point(at), turn: carriedTurning(turn, passage), size });
      if (own.away) fetched();
      const { riding, settling } = own;
      const way = passage.direction;
      change({
        placed: through(own.placed),
        settling: settling && { ...settling, from: through(settling.from), stood: passage.point(settling.stood) },
        riding: riding && {
          ...riding, aboard: riding.aboard && aboardThrough(riding.aboard, passage), from: through(riding.from), stood: passage.point(riding.stood),
          state: { ...riding.state, at: passage.point(riding.state.at), velocity: way(riding.state.velocity), up: normalize(way(riding.state.up)), nose: normalize(way(riding.state.nose)), normal: normalize(way(riding.state.normal)), level: normalize(way(riding.state.level)), trick: null, way: normalize(way(riding.state.way)), memory: { ...riding.state.memory, felt: [] } },
        },
      });
    },
    keep: () => {
      const kept: BoardState = own.away?.stage === 'thrown' ? { ...own, away: fliesFrom(own.placed, lastSeen.rider) } : own;
      return () => {
        if (own.away?.stage === 'thrown') rigid.remove(own.away.body);
        own = kept;
      };
    },
    isCarried: () => own.away === null,
    placed: () => own.placed,
    pack: (out) => {
      const { turn, at, size } = own.placed;
      out.set([...turn.map((part) => part * Math.sqrt(size)), ...at], BOARD_ROW.turn);
      out[BOARD_ROW.own] = ON_THE_BOARD.number;
      return out;
    },
    rods: () => {
      const reach = HOVERBOARD.long / 2 - ON_THE_BOARD.shades;
      return own.isOwned && !own.isHidden ? [{ from: placedBy(own.placed, [0, 0, -reach]), to: placedBy(own.placed, [0, 0, reach]), radius: ON_THE_BOARD.shades * own.placed.size }] : [];
    },
  };
}

export const newBoardRow = (): Float32Array => new Float32Array(BOARD_ROW_FLOATS);
