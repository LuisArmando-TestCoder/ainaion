/** @central The being and its staff glider together. One number, `carried`, says where the staff is: 0 across the back, 1 shut in the hand, 2 open overhead, and everything between is the way from one to the next, the same in both directions. So stowing is drawing run backwards and folding is unfolding run backwards. `wish` is where the being wants it. Open and off the ground, the wing flies and the flight model takes over, and the run that led to the leap does not count as a wish to dive; with its feet back on the ground the being runs out its speed, folds the wing and stows it. */
import { glidingStance, GLIDING_POSE } from '../anim/gliding-poses.ts';
import { armHolding, type Elbows, elbowsOf, withElbowsFollowing } from '../anim/holding.ts';
import { reachedPose, type HeldBar, type Reached } from '../anim/reaching.ts';
import { type BodyPose, sideSign, type Side } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { blendedTurn, joined, turnToBasis, undone } from '../math/quaternion.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { barGrip, GLIDER, GLIDER_ROW, GLIDER_ROW_FLOATS } from '../world/glider.ts';
import type { Passage } from '../world/portal.ts';
import type { LastCanyon } from '../world/stair-plan.ts';
import { inTheWorld } from './boating.ts';
import { guidedShare, launched, readingOf, stepFlight, wingAxes, type FlightReading, type FlightState, type FlyerAsk } from './glider-flight.ts';
import { placedPoint, type Placed } from './rowboat.ts';
import { swimming, type Ground, type WalkerState } from './walker.ts';

const DEGREE = Math.PI / 180;

export const CARRIED = { back: 0, hand: 1, open: 2 } as const;

export const GLIDING = {
  reach: 3,
  standsAt: 0.96,
  stowSeconds: 1.05,
  openSeconds: 2.3,
  takeSeconds: 1.3,
  hurries: 2.6,
  back: { lean: 42 * DEGREE, at: [0, -0.06, -0.15], grips: -0.45, seated: { lean: 68 * DEGREE, slides: 0.12 } },
  hand: { at: [0.31, 1.13, 0.2], tips: 7 * DEGREE, grips: 0 },
  drawnOver: [0.42, 0.12, -0.3],
  liftsAhead: 0.34,
  overhead: { at: [0, 1.9, -0.34], grips: 0.33, nose: 3 * DEGREE },
  tailClears: 0.05,
  reachesFor: 0.3,
  unfoldsFrom: 0.36,
  regrips: [0.06, 0.34],
  swaps: [0.55, 0.72],
  fliesFrom: 0.72,
  fliesAbove: 0.65,
  launchNose: -5 * DEGREE,
  leap: { ahead: 2.8, up: 2, whileFalling: 4 },
  proneAbove: { stays: 2.6, returns: 4.2 },
  proneAfter: 0.4,
  proneSeconds: 0.9,
  deploysAtLeast: 0.35,
  looksAhead: 0.35,
  followsDown: 3,
  walls: 0.9,
  touchesWater: 0.75,
  ridge: { across: 7, fades: 26, most: 3.2 },
  restsUnder: 0.7,
  restsFor: 0.35,
  staffShades: 0.45,
} as const;

export type GliderStage = 'none' | 'waiting' | 'taking' | 'back' | 'hand' | 'turning' | 'open' | 'flying';

export interface Glide extends Reached {
  readonly walker: WalkerState;
  readonly hasLanded: boolean;
  readonly effort: number;
}

export interface GliderRod {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
}

export interface Gliding {
  readonly stage: () => GliderStage;
  readonly isFlying: () => boolean;
  readonly carried: () => number;
  readonly flight: () => (FlightState & FlightReading & { readonly prone: number }) | null;
  readonly inReach: (position: Vec3) => boolean;
  readonly berth: () => { readonly spot: Vec3; readonly facing: Vec3 };
  readonly take: () => void;
  readonly turnWings: () => boolean;
  readonly turnHand: () => boolean;
  readonly putAway: () => void;
  readonly hold: (body: Reached, walker: WalkerState, seconds: number, seated?: number) => Reached;
  readonly leavesGround: (walker: WalkerState, land: Ground) => boolean;
  readonly fly: (walker: WalkerState, ask: FlyerAsk, wind: Vec3, land: Ground, seconds: number) => Glide;
  readonly carry: (passage: Passage) => void;
  readonly abandon: (body: BodyPose) => void;
  readonly hide: () => void;
  readonly give: () => void;
  readonly placed: () => Placed;
  readonly pack: (out: Float32Array) => Float32Array;
  readonly rods: () => readonly GliderRod[];
}

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const eased = (value: number, from = 0, to = 1): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const toward = (value: number, goal: number, most: number): number => value + clamp(goal - value, -most, most);

export const spreadOf = (carried: number): number => clamp((carried - 1 - GLIDING.unfoldsFrom) / (1 - GLIDING.unfoldsFrom), 0, 1);

function headed(up: Vec3, forward: Vec3): Quaternion {
  return turnToBasis(cross(up, forward), up, forward);
}

function staffTurn(head: Vec3, over: Vec3): Quaternion {
  const z = normalize(head);
  const y = normalize(tangentPart(over, z));
  return turnToBasis(cross(y, z), y, z);
}

export function onTheBack(body: BodyPose, seated = 0): Placed {
  const chest = frameOf(body, 'chest');
  const { at, seated: sits } = GLIDING.back;
  const lean = GLIDING.back.lean + (sits.lean - GLIDING.back.lean) * seated;
  const local = ([x, y, z]: Vec3): Vec3 => add(add(scale(chest.right, x), scale(chest.up, y)), scale(chest.forward, z));
  const head = local([-Math.sin(lean), Math.cos(lean), 0]);
  return { turn: staffTurn(head, scale(chest.forward, -1)), at: add(add(body.chest, local(at)), scale(head, sits.slides * seated)) };
}

function byTheBody(body: BodyPose, walker: Pick<WalkerState, 'position' | 'forward'>, [x, y, z]: Vec3): Vec3 {
  const up = normalize(walker.position);
  const right = cross(up, walker.forward);
  return add(body.pelvis, add(add(scale(right, x), scale(up, y - 0.944)), scale(walker.forward, z)));
}

export function inTheHand(body: BodyPose, walker: WalkerState): Placed {
  const up = normalize(walker.position);
  const { at, tips } = GLIDING.hand;
  const head = add(scale(up, Math.cos(tips)), scale(walker.forward, Math.sin(tips)));
  const middle = byTheBody(body, walker, at);
  const tail = dot(middle, up) - Math.cos(tips) + GLIDER.tail + 1 - length(walker.position);
  return { turn: staffTurn(head, scale(walker.forward, -1)), at: add(middle, scale(up, Math.max(0, GLIDING.tailClears - tail))) };
}

export function overhead(body: BodyPose, walker: WalkerState): Placed {
  const up = normalize(walker.position);
  const { at, nose } = GLIDING.overhead;
  return { turn: staffTurn(add(scale(walker.forward, Math.cos(nose)), scale(up, Math.sin(nose))), up), at: byTheBody(body, walker, at) };
}

const placedBetween = (from: Placed, to: Placed, share: number): Placed => ({ turn: blendedTurn([from.turn, to.turn], [1 - share, share]), at: mix(from.at, to.at, share) });

export function staffAt(carried: number, body: BodyPose, walker: WalkerState, seated = 0): Placed {
  if (carried <= 0) return onTheBack(body, seated);
  const hand = inTheHand(body, walker);
  if (carried < 1) {
    const back = onTheBack(body, seated);
    const moved = eased(carried, GLIDING.reachesFor, 1);
    if (moved <= 0) return back;
    const over = byTheBody(body, walker, [GLIDING.drawnOver[0], 1.13 + GLIDING.drawnOver[1], GLIDING.drawnOver[2]]);
    const rest = 1 - moved;
    return { turn: blendedTurn([back.turn, hand.turn], [rest, moved]), at: add(add(scale(back.at, rest * rest), scale(over, 2 * rest * moved)), scale(hand.at, moved * moved)) };
  }
  const open = overhead(body, walker);
  const lifts = carried - 1;
  const { share, tips, crosses } = { share: eased(lifts, 0, 0.42), tips: eased(lifts, 0.06, 0.46), crosses: eased(lifts, 0.4, 0.66) };
  const up = normalize(walker.position);
  const right = cross(up, walker.forward);
  const straight = mix(hand.at, open.at, share);
  const aside = dot(sub(hand.at, open.at), right);
  return { turn: blendedTurn([hand.turn, open.turn], [1 - tips, tips]), at: add(add(straight, scale(right, aside * (share - crosses))), scale(walker.forward, GLIDING.liftsAhead * Math.sin(Math.PI * share))) };
}

export function staffGrip(placed: Placed, along: number): HeldBar {
  return { at: placedPoint(placed, [0, 0, along]), thumbward: rotateByQuaternion(placed.turn, [0, 0, 1]), radius: along > 0.4 ? GLIDER.core : GLIDER.casing };
}

function gripOn(placed: Placed, side: Side, spread: number): HeldBar {
  const { at, thumbward, radius } = barGrip(sideSign(side), spread);
  return { at: placedPoint(placed, at), thumbward: rotateByQuaternion(placed.turn, thumbward), radius };
}

export function gripAlong(carried: number): number {
  const { back, hand, overhead: over } = GLIDING;
  if (carried <= 1) return back.grips + (hand.grips - back.grips) * eased(carried, GLIDING.reachesFor, 0.95);
  return hand.grips + (over.grips - hand.grips) * eased(carried - 1, 0, 0.4);
}

export function handsOnStaff(body: Reached, placed: Placed, carried: number): Reached {
  const onBar = eased(carried - 1, GLIDING.swaps[0], GLIDING.swaps[1]);
  const spread = spreadOf(carried);
  const swinging = clamp(carried - 1, 0, 1);
  const staffed = armHolding(body, 'R', staffGrip(placed, gripAlong(carried)), eased(carried, 0, GLIDING.reachesFor), eased(carried - 1, GLIDING.regrips[0], GLIDING.regrips[1]));
  if (swinging <= GLIDING.swaps[0]) return staffed;
  return armHolding(armHolding(staffed, 'R', gripOn(placed, 'R', spread), onBar), 'L', gripOn(placed, 'L', spread), onBar);
}

export function heldGliding(state: FlightState, prone: number, sway: number, spread: number): Reached {
  const { nose, over, right } = wingAxes(state);
  const wing: Placed = { turn: turnToBasis(scale(right, -1), over, nose), at: state.at };
  const up = normalize(state.at);
  const level = headed(up, normalize(tangentPart(nose, up)));
  const frame: Placed = { turn: blendedTurn([level, wing.turn], [1 - prone, prone]), at: state.at };
  const inFrame = joined(undone(frame.turn), wing.turn);
  const grips = Object.fromEntries((['L', 'R'] as const).map((side) => {
    const { at, thumbward, radius } = barGrip(sideSign(side), spread);
    return [side, { at: rotateByQuaternion(inFrame, at), thumbward: rotateByQuaternion(inFrame, thumbward), radius }];
  })) as Record<Side, HeldBar>;
  const middle = scale(add(grips.L.at, grips.R.at), 0.5);
  const shift = scale(sub(middle, [0, GLIDER.bar.at[1], GLIDER.bar.at[2]]), 0.6);
  return inTheWorld(reachedPose(glidingStance({ prone, sway, shift, grips })), frame);
}

function ridgeLift(at: Vec3, wind: Vec3, feetAbove: number, land: Ground): number {
  const speed = length(wind);
  if (speed < 0.5) return 0;
  const { across, fades, most } = GLIDING.ridge;
  const along = scale(wind, across / speed);
  const rises = (land.under(normalize(add(at, along))).radius - land.under(normalize(sub(at, along))).radius) / (2 * across);
  return Math.min(most, Math.max(0, rises) * speed * Math.exp(-Math.max(0, feetAbove) / fades));
}

export function createGliding(waits: LastCanyon | null): Gliding {
  const standing: Placed | null = waits && { turn: staffTurn(waits.at, scale(waits.facing, -1)), at: scale(normalize(waits.at), length(waits.at) + GLIDING.standsAt) };
  let isOwned = false;
  let taking: number | null = null;
  let carried = 0;
  let wish: number = CARRIED.back;
  let isHurried = false;
  let placed: Placed = standing ?? { turn: [0, 0, 0, 1], at: [0, 0, 0] };
  let state: FlightState | null = null;
  let reading: FlightReading = { airspeed: 0, angle: 0, load: 0, sink: 0, isStalled: false };
  let prone = 0;
  let sway = 0;
  let flownFor = 0;
  let restedFor = 0;
  let hasFlown = false;
  let mayDive = false;
  let spin = 0;
  let isHidden = false;
  let elbows: Elbows | null = null;

  const goFor = (goal: number, hurried: boolean): void => {
    [wish, isHurried, restedFor] = [goal, hurried, 0];
  };
  const feetAboveAt = (at: Vec3, land: Ground): number => {
    const floor = Math.max(land.under(normalize(at)).radius, (land.sea ?? -Infinity) - GLIDING.touchesWater);
    return length(at) - GLIDING_POSE.feetBelow - floor;
  };
  const moveOn = (seconds: number): void => {
    const span = carried > 1 || (carried === 1 && wish > 1) ? GLIDING.openSeconds : GLIDING.stowSeconds;
    const next = toward(carried, wish, (seconds / span) * (isHurried ? GLIDING.hurries : 1));
    carried = (carried - 1) * (next - 1) < 0 ? 1 : next;
  };
  const walkerUnder = (walker: WalkerState, flying: FlightState): WalkerState => {
    const up = normalize(flying.at);
    const speed = length(tangentPart(flying.velocity, up));
    return { ...walker, position: sub(flying.at, scale(up, GLIDING_POSE.feetBelow)), forward: normalize(tangentPart(flying.nose, up)), speed, fallSpeed: -dot(flying.velocity, up), blocked: false, grounded: false, slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, air: 1, airJumps: 0, jumpHeld: true, feat: 'none', featProgress: 0, ledge: null };
  };

  return {
    stage: () => {
      if (taking !== null) return 'taking';
      if (!isOwned) return standing ? 'waiting' : 'none';
      if (state) return 'flying';
      if (carried !== wish) return 'turning';
      return carried === CARRIED.back ? 'back' : carried === CARRIED.hand ? 'hand' : 'open';
    },
    isFlying: () => state !== null,
    carried: () => carried,
    flight: () => state && { ...state, ...reading, prone },
    inReach: (position) => !isOwned && taking === null && waits !== null && distanceBetween(position, waits.at) < GLIDING.reach,
    berth: () => {
      const { at, facing } = waits!;
      const up = normalize(at);
      const [x, , z] = GLIDING.hand.at;
      return { spot: normalize(sub(at, add(scale(cross(up, facing), x), scale(facing, z)))), facing };
    },
    take: () => {
      if (isOwned || !standing) return;
      [taking, placed] = [0, standing];
    },
    turnWings: () => {
      if (!isOwned || taking !== null) return false;
      goFor(wish === CARRIED.open ? CARRIED.back : CARRIED.open, state !== null);
      if (!state) hasFlown = false;
      if (state) isHurried = true;
      return true;
    },
    turnHand: () => {
      if (!isOwned || taking !== null || state) return false;
      goFor(wish === CARRIED.back ? CARRIED.hand : CARRIED.back, false);
      return true;
    },
    putAway: () => {
      if (isOwned && wish !== CARRIED.back) goFor(CARRIED.back, true);
    },
    hold: (body, walker, seconds, seated = 0) => {
      isHidden = false;
      const smoothed = (reached: Reached): Reached => {
        const shown = elbows ? withElbowsFollowing(reached, elbows, seconds) : reached;
        elbows = elbowsOf(shown);
        return shown;
      };
      if (taking !== null) {
        taking += seconds / GLIDING.takeSeconds;
        const lifted = eased(taking, 0.45, 1);
        placed = placedBetween(standing!, inTheHand(body.pose, walker), lifted);
        const reached = armHolding(body, 'R', staffGrip(placed, 0), eased(taking, 0, 0.42));
        if (taking >= 1) {
          [taking, isOwned, carried] = [null, true, CARRIED.hand];
          goFor(CARRIED.open, false);
        }
        return smoothed(reached);
      }
      if (!isOwned) return body;
      const isBusy = swimming(walker) || walker.slide > 0.2 || walker.ledge !== null || walker.feat === 'roll';
      if (isBusy && wish !== CARRIED.back) goFor(CARRIED.back, true);
      if (!walker.grounded && wish === CARRIED.open) isHurried = true;
      if (hasFlown && walker.grounded && carried === CARRIED.open && wish === CARRIED.open) {
        restedFor = Math.abs(walker.speed) < GLIDING.restsUnder ? restedFor + seconds : 0;
        if (restedFor > GLIDING.restsFor) goFor(CARRIED.back, false);
      }
      moveOn(seconds);
      if (carried === wish) isHurried = false;
      reading = { airspeed: 0, angle: 0, load: 0.12 * spreadOf(carried) + Math.min(0.5, (walker.speed / 9) ** 2), sink: 0, isStalled: false };
      spin += (walker.speed * seconds) / 6;
      placed = staffAt(carried, body.pose, walker, seated);
      if (carried <= 0) {
        elbows = null;
        return body;
      }
      return smoothed(handsOnStaff(body, placed, carried));
    },
    leavesGround: (walker, land) => {
      if (state || !isOwned || wish !== CARRIED.open || carried - 1 < GLIDING.fliesFrom || walker.grounded || walker.ledge !== null || walker.feat === 'roll' || swimming(walker)) return false;
      if (feetAboveAt(placed.at, land) < GLIDING.fliesAbove) return false;
      const up = normalize(placed.at);
      const nose = add(scale(walker.forward, Math.cos(GLIDING.launchNose)), scale(up, Math.sin(GLIDING.launchNose)));
      const { ahead, up: rises, whileFalling } = GLIDING.leap;
      const pushes = 1 - eased(walker.fallSpeed, 0, whileFalling);
      state = launched(placed.at, add(scale(walker.forward, walker.speed + ahead * pushes), scale(up, rises * pushes - walker.fallSpeed)), nose);
      [prone, sway, flownFor, hasFlown, mayDive] = [0, 0, 0, true, false];
      return true;
    },
    fly: (walker, asked, wind, land, seconds) => {
      const before = state!;
      mayDive ||= asked.pitch <= 0;
      const ask = mayDive ? asked : { ...asked, pitch: 0 };
      elbows = null;
      moveOn(seconds);
      const spread = spreadOf(carried);
      const up = normalize(before.at);
      flownFor += seconds;
      const below = feetAboveAt(before.at, land);
      const ahead = feetAboveAt(add(before.at, scale(before.velocity, GLIDING.looksAhead)), land) + dot(before.velocity, up) * -GLIDING.looksAhead;
      const feetAbove = Math.min(below, Math.max(ahead, below - 1.5));
      const groundFalls = clamp((ahead - below) / GLIDING.looksAhead, 0, GLIDING.followsDown);
      const air = add(wind, scale(up, ridgeLift(before.at, wind, below, land)));
      const next = stepFlight(before, ask, { wind: air, feetAbove, prone, groundFalls, spread: Math.max(GLIDING.deploysAtLeast, spread) }, seconds);
      reading = readingOf(next, air);
      const landing = guidedShare(feetAbove, reading.sink);
      const wantsProne = flownFor > GLIDING.proneAfter && below > (flownFor < GLIDING.proneAfter + GLIDING.proneSeconds || prone > 0.9 ? GLIDING.proneAbove.stays : GLIDING.proneAbove.returns) && landing < 0.5 && wish === CARRIED.open ? 1 : 0;
      prone = toward(prone, wantsProne, seconds / GLIDING.proneSeconds);
      sway += (-ask.bank - sway) * (1 - Math.exp(-4 * seconds));
      spin += (reading.airspeed * seconds) / 6;
      const lies = eased(prone);
      const feet = feetAboveAt(next.at, land);
      const hasHitWall = feet < -GLIDING.walls;
      const letsGo = wish !== CARRIED.open && carried - 1 < GLIDING.fliesFrom;
      if (hasHitWall) {
        const stopped = { ...before, velocity: scale(up, Math.min(0, dot(before.velocity, up))) };
        goFor(CARRIED.back, true);
        state = null;
        return { ...heldGliding(before, lies, sway, spread), walker: walkerUnder(walker, stopped), hasLanded: true, effort: 0.3 };
      }
      state = next;
      const { nose, over, right } = wingAxes(next);
      placed = { turn: turnToBasis(scale(right, -1), over, nose), at: next.at };
      const reached = heldGliding(next, lies, sway, spread);
      const hasLanded = feet <= 0 || letsGo;
      if (hasLanded) state = null;
      return { ...reached, walker: walkerUnder(walker, next), hasLanded, effort: 0.16 + 0.2 * Math.abs(ask.bank) + 0.2 * Math.max(0, -ask.pitch) };
    },
    carry: (passage) => {
      const through = (turn: Quaternion): Quaternion => {
        const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) => normalize(passage.direction(rotateByQuaternion(turn, axis)))) as [Vec3, Vec3, Vec3];
        return turnToBasis(x, y, z);
      };
      elbows = null;
      if (!isOwned) return;
      placed = { turn: through(placed.turn), at: passage.point(placed.at) };
      state = state && { ...state, at: passage.point(state.at), velocity: passage.direction(state.velocity), nose: normalize(passage.direction(state.nose)) };
    },
    abandon: (body) => {
      [state, taking, elbows] = [null, null, null];
      if (!isOwned) {
        if (standing) placed = standing;
        return;
      }
      [carried, wish, isHurried, prone] = [0, CARRIED.back, false, 0];
      placed = onTheBack(body);
    },
    hide: () => {
      isHidden = isOwned;
    },
    give: () => {
      isOwned = true;
    },
    placed: () => placed,
    pack: (out) => {
      const isShown = !isHidden && (isOwned || standing !== null);
      out.set([...placed.turn, ...placed.at], GLIDER_ROW.turn);
      out[GLIDER_ROW.spread] = spreadOf(carried);
      out[GLIDER_ROW.load] = state || carried > 1 ? clamp(reading.load, -0.4, 1.8) : 0;
      out[GLIDER_ROW.pace] = reading.airspeed;
      out[GLIDER_ROW.spin] = spin;
      out[GLIDER_ROW.shown] = isShown ? 1 : 0;
      return out;
    },
    rods: () => (isHidden || (!isOwned && !standing) || spreadOf(carried) > GLIDING.staffShades ? [] : [{ from: placedPoint(placed, [0, 0, GLIDER.tail]), to: placedPoint(placed, [0, 0, GLIDER.head]), radius: GLIDER.casing }]),
  };
}

export const newGliderRow = (): Float32Array => new Float32Array(GLIDER_ROW_FLOATS);
