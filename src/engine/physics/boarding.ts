/** @central The being and its hoverboard together. One number, `carried`, says where the board is when nobody rides it: 0 small on the belt at the left hip, 1 whole in the left hand, and everything between is the way from one to the other. `mount` lays it under the feet with whatever speed the being has, from standing, from a fall or from a flight, and physics/hover-ride.ts moves it from there; `stepOff` lets it slow down first, or leaves at once high in the air. Whoever `bails` loses it, and physics/board-homing.ts brings it back. Tricks turn the rider about their own middle, so the board swings out beneath them, and a flip turns the board alone. What the ride feels is told to anim/riding-poses.ts, the joint springs take the jolts, and both hands stay free for whatever else is carried. The body keeps its own facing when the board turns half round in the air, so a landing the other way is the same stance with the other foot ahead. */
import type { OnItsCarrier } from './on-its-carrier.ts';
import { carriedTurning } from './gateway.ts';
import { armOf, type ArmHolds, turnedToward, withArmsHolding } from '../anim/holding.ts';
import { compressed, type JointSprings, RELAXED, stepJointSprings } from '../anim/joint-springs.ts';
import { BOARD_TRICK_NAMES, BOARD_TRICKS, type BoardTrickName, trickAt } from '../anim/board-tricks.ts';
import type { Reached } from '../anim/reaching.ts';
import { grabPlace, GRABS, type GrabName, type Pull, type RideFeel, ridingPose, type TrickName } from '../anim/riding-poses.ts';
import { JOINTS, type BodyPose, type Side } from '../body/anatomy.ts';
import { mixedTurns } from '../body/arm-joints.ts';
import { carryingShape } from '../body/book-grip.ts';
import { blendedShape, HAND_SHAPES, heldLoose } from '../body/hands.ts';
import { frameOf } from '../body/frames.ts';
import { blendedBodily } from '../body/pose-blend.ts';
import { enforceLimits, type MutablePose } from '../body/joint-limits.ts';
import { placedBy, type Pose, poseBetween, riding as carriedOn } from '../math/pose.ts';
import { blendedTurn, joined, NO_TURN, turnAbout, turnToBasis } from '../math/quaternion.ts';
import { type Sprung, sprungTo } from '../mappings/rigging/index.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { BOARD_ROW, BOARD_ROW_FLOATS, HOVERBOARD } from '../world/hoverboard.ts';
import { inTheWorld } from './boating.ts';
import { driven, fliesFrom, type Homing, hurriedHome, placeOf, type Rider, thrownOff, BOARD_HOMING } from './board-homing.ts';
import { UNDER_THE_FEET } from './board-body.ts';
import { BOARD_CARRIED, boardAtTheHip, boardInHand } from './board-in-hand.ts';
import { BOOK_ARMS, carryingTurns } from './book-carrying.ts';
import { ACCEPTS, handOf, NO_HANDS } from './carrying.ts';
import type { GliderRod } from './gliding.ts';
import { holdUnder } from './board-grip.ts';
import { isOffTheField, NO_RIDER_ASK, paceShare, type RideLand, type RiderAsk, type RideState, setOff, stepRide, swungOut, slipOf } from './hover-ride.ts';
import { createRigidBodies, type Embodied } from './rigid-bodies.ts';
import { isDown } from './landing.ts';
import { gapToward, solidIn } from './surface.ts';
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
  leavesAloft: 5,
  launches: { above: 1.5, after: 0.3 },
  follows: 13,
  tricksIn: 0.22,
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
  readonly mount: (walker: WalkerState, body: BodyPose, velocity?: Vec3) => boolean;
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

interface Riding {
  readonly state: RideState;
  readonly springs: JointSprings;
  readonly shown: BodyPose | null;
  readonly seconds: number;
  readonly isLeaving: boolean;
  readonly trick: TrickName | null;
  readonly tricking: number;
  readonly braking: number;
  readonly pulls: Pull;
  readonly pressed: Sprung<number>;
  readonly from: Pose;
  readonly stood: Vec3;
  readonly deck: Pose;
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
const HAND = ACCEPTS.board.alone;
const LEADS: Side = 'L';
const OTHER: Readonly<Record<Side, Side>> = { L: 'R', R: 'L' };
const AT_ORIGIN: Pose = { at: [0, 0, 0], turn: [0, 0, 0, 1], size: 1 };
const NO_BOARD: BoardState = { away: null, isOwned: false, isHidden: false, carried: 0, wish: 0, isHurried: false, waits: false, placed: AT_ORIGIN, arms: NO_HOLDS, riding: null, settling: null };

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
  const level = flows ? Math.max(flows.radius, ground.sea ?? -Infinity) : (ground.sea ?? -Infinity);
  const nearby = Math.cos(ON_THE_BOARD.poolsWithin / length(at));
  const isSea = isOutside && !flows;
  const bare = ground.beneathTrees ?? ground.under;
  const isWater = level > bare(up).radius;
  const isSolid = solidIn(ground);
  return {
    gravity: gravityOf(ground, at),
    holds: holdUnder(ground, up, isWater),
    isWater,
    heightAt: (direction) => {
      const floor = bare(direction).radius;
      return level > floor && (isSea || dot(direction, up) > nearby) ? level : floor;
    },
    ...(!isOutside && { roomOver: (floor: Vec3, most: number) => gapToward(isSolid, add(floor, scale(normalize(floor), 0.1)), normalize(floor), most) ?? most }),
    ...(ground.wood && { isTrunk: ground.wood.holds }),
  };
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
      spinning: smoothstep(1, 4, Math.abs(state.spin[1])),
      braking: smoothstep(0, 1, ride.braking),
      pull: pullShown(ride.pulls),
      pressed: ride.pressed.value,
      clearance: Math.max(0.1, length(state.at) - land.heightAt(normalize(state.at))),
      wobble: state.wobble,
      seconds: ride.seconds,
      trick: ride.trick,
      tricking: smoothstep(0, 1, ride.tricking),
      folds: moment?.folds ?? 0,
      winds: moment?.winds ?? 0,
      alsoGrabs: moment?.grabs[1] ?? null,
      busy,
    };
  };

  const posed = (ride: Riding, feel: RideFeel, isSwitch: boolean, seconds: number): BodyPose => {
    const goal = compressed(ridingPose(feel), ride.springs, { share: 1, onFeet: 1 - feel.aloft, freeArms: 1 - feel.tricking });
    const faced = isSwitch ? turnedRound(goal) : goal;
    const shown = { ...(ride.shown ? blendedBodily(ride.shown, faced, 1 - Math.exp(-ON_THE_BOARD.follows * seconds)) : faced) } as MutablePose;
    enforceLimits(shown);
    return shown;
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
    mount: (walker, body, velocity = velocityOf(walker)) => {
      if (!own.isOwned || own.riding) return false;
      if (own.away && !isNear()) {
        change({ away: hurriedHome(own.away, rigid, lastSeen.rider, lastSeen.land) });
        return false;
      }
      const up = normalize(walker.position);
      const state = setOff(add(walker.position, scale(up, ON_THE_BOARD.setsOffAbove)), walker.forward, velocity);
      const from = own.carried > 0 || own.away ? own.placed : boardAtTheHip(body);
      change({ riding: { state, springs: RELAXED, shown: null, seconds: 0, isLeaving: false, trick: null, tricking: 0, braking: 0, pulls: { left: 0, ahead: 0 }, pressed: { value: 0, speed: 0 }, from, stood: walker.position, deck: AT_ORIGIN }, away: null, arms: NO_HOLDS, carried: 0, wish: 0, waits: false, settling: null });
      return true;
    },
    stepOff: () => {
      if (!own.riding) return false;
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
      change({ away, placed: placeOf(away, rigid, rider, land) });
      const isLeft = away.stage === 'waiting' && distanceBetween(own.placed.at, rider.at) > BOARD_HOMING.leftBehind;
      if (isLeft) fetched();
    },
    isBeside: () => own.away !== null && isNear(),
    ride: (walker, asked, ground, busy, seconds) => {
      const before = own.riding!;
      const land = rideLandOf(ground, before.state.at);
      const ask: RiderAsk = before.isLeaving ? { ...NO_RIDER_ASK, steer: asked.steer, throttle: -1 } : { ...asked, tricks: tricksFor(busy) };
      const { state, struck, landed, bails } = stepRide(before.state, ask, land, seconds);
      const isAloft = isOffTheField(state);
      const wanted = isAloft ? (grabbedNow(state) ?? trickOf(ask)) : null;
      const isSame = wanted === before.trick;
      const tricking = toward(before.tricking, wanted && isSame ? 1 : 0, seconds / ON_THE_BOARD.tricksIn);
      const trick = tricking > 0 ? before.trick : wanted;
      const springs = stepJointSprings(before.springs, Math.max(0, state.load - 1) * ON_THE_BOARD.weighs, seconds);
      const ride: Riding = { ...before, state, springs, trick, tricking, deck: deckUnder(before.deck, state, seconds), ...pushedIn(before, state, ask, seconds), seconds: before.seconds + seconds };
      const feel = feelOf(ride, state, land, busy);
      const shown = posed(ride, feel, state.isSwitch, seconds);
      const next = walkerOn(walker, state);
      const lays = smoothstep(0, ON_THE_BOARD.lays, ride.seconds);
      const frame = carriedOn(bodyFrame(state), ride.deck);
      const placed = lays < 1 ? poseBetween(movedBy(before.from, sub(state.at, before.stood)), frame, lays) : frame;
      const speed = length(state.velocity);
      const isHigh = isAloft && state.clearance > ON_THE_BOARD.leavesAloft;
      const hasLeft = before.isLeaving && (isHigh || (!isAloft && speed < ON_THE_BOARD.leavesBelow));
      const isLaunching = isAloft && state.airFor > ON_THE_BOARD.launches.after && state.clearance > ON_THE_BOARD.launches.above;
      if (bails) change({ isHidden: false, placed, riding: null, away: thrownOff(rigid, frame, state.velocity, before.state.spin) });
      else change({ isHidden: false, placed, riding: hasLeft ? null : { ...ride, shown }, ...(hasLeft && { settling: { from: frame, stood: state.at, spent: 0 } }) });
      const body = inTheWorld({ pose: shown, hands: handsOn(ride, feel.lead, busy) }, bodyFrame(state));
      return { ...body, walker: hasLeft && !isHigh ? { ...next, grounded: false, fallSpeed: -ON_THE_BOARD.hopsOff } : next, hasLeft, looks: lookingAlong(body.pose, next), isLaunching, struck, landed, bailedFrom: bails ? state.at : null, effort: 0.1 + 0.25 * state.crouch + 0.2 * Math.min(1, Math.abs(state.lean)) + 0.15 * state.sliding };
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
          ...riding, from: through(riding.from), stood: passage.point(riding.stood),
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
