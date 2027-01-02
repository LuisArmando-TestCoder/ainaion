/** @central The being and its staff glider together. One number, `carried`, says where the staff is: 0 across the back, 1 shut in the hand, 2 open overhead, and everything between is the way from one to the next, the same in both directions. So stowing is drawing run backwards and folding is unfolding run backwards. `wish` is where the being wants it. Open and off the ground, the wing flies and the flight model takes over, and the run that led to the leap does not count as a wish to dive; with its feet back on the ground the being runs out its speed, folds the wing and stows it. */
import type { OnItsCarrier } from './on-its-carrier.ts';
import { carriedTurning } from './gateway.ts';
import { glidingStance, GLIDING_POSE } from '../anim/gliding-poses.ts';
import { type ArmHold, type ArmHolds, armOf, onTheWay, turnedToward, turnsHolding, withArmsHolding } from '../anim/holding.ts';
import { reachedPose, type HeldBar, type Reached } from '../anim/reaching.ts';
import { type BodyPose, SIDES, sideSign, type Side } from '../body/anatomy.ts';
import { type ArmTurns, barInHand, mixedTurns, type PlacedArm } from '../body/arm-joints.ts';
import { frameOf, orthogonalTo } from '../body/frames.ts';
import { type BarToHold, gripAround } from '../body/grip.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { blendedTurn, joined, turnToBasis, undone } from '../math/quaternion.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { barGrip, GLIDER, GLIDER_ROW, GLIDER_ROW_FLOATS } from '../world/glider.ts';
import type { LastCanyon } from '../world/stair-plan.ts';
import { BOTH_HANDS, handOf, NO_HANDS } from './carrying.ts';
import { inTheWorld } from './boating.ts';
import { guidedShare, launched, readingOf, stepFlight, wingAxes, type FlightReading, type FlightState, type FlyerAsk } from './glider-flight.ts';
import { placedPoint, type Placed } from './rowboat.ts';
import { isDown } from './landing.ts';
import { ridgeLift } from './ridge-lift.ts';
import { gravityOf, swimming, type Ground, type WalkerState } from './walker.ts';

const DEGREE = Math.PI / 180;

export const CARRIED = { back: 0, hand: 1, open: 2 } as const;

const inDegrees = (ahead: number, out: number, inward: number, bend: number, palmDown: number, toPalm: number, toThumb: number): ArmTurns => ({ ahead: ahead * DEGREE, out: out * DEGREE, inward: inward * DEGREE, bend: bend * DEGREE, palmDown: palmDown * DEGREE, toPalm: toPalm * DEGREE, toThumb: toThumb * DEGREE });

export const GLIDER_ARMS = {
  overTheShoulder: inDegrees(48, 88, -52, 118, 0, -38, 14),
  lifted: inDegrees(100, 95, -20, 92, -18, -14, 2),
  aside: inDegrees(-12, 14, -25, 106, -14, 4, -8),
  carrying: inDegrees(-8, 11, -6, 85, -13, 14, 5),
  overhead: inDegrees(116, 88, 20, 56, -42, -10, 0),
  onTheBar: inDegrees(46, 40, 28, 90, 40, 15, -12),
  onTheBarLying: inDegrees(70, 48, 5, 108, 48, 10, -14),
} as const satisfies Record<string, ArmTurns>;

export const GLIDING = {
  reach: 3,
  standsAt: 0.96,
  drawSeconds: 1.05,
  spinSeconds: 1.7,
  openSeconds: 2.8,
  takeSeconds: 1.3,
  hurries: 2.6,
  back: { lean: 35 * DEGREE, at: [0, -0.06, -0.155], grips: 0.45, seated: { lean: 68 * DEGREE, slides: 0.12 }, laid: { lean: 4 * DEGREE, at: [0.4, -0.1, -0.06] } },
  setDown: { aside: 0.36, clears: 0.004, swingsOut: 0.12, toHand: [0, 0.42], toFloor: [0.42, 0.85], grasps: [0.2, 0.42], letsGo: [0.56, 0.72] },
  hand: { at: [0.31, 1.13, 0.2], tips: 7 * DEGREE, grips: 0 },
  overhead: { at: [0, 0.486, -0.21], grips: 0.28, nose: 3 * DEGREE },
  tailClears: 0.05,
  reachesFor: 0.3,
  letsGoBy: 0.42,
  isOverhead: [0.32, 0.42],
  drawn: { lifts: [0.3, 0.68], spins: [0.62, 0.92], settles: [0.86, 1] },
  raised: { swingsOut: [0, 0.1], spins: [0.04, 0.24], lifts: [0.2, 0.42] },
  loosens: 0.35,
  slidesPerSecond: 2.4,
  spinsPerSecond: 14,
  unfoldsFrom: 0.42,
  swaps: { L: [0.5, 0.64], R: [0.64, 0.8] },
  fliesFrom: 0.8,
  graspsPerSecond: 5,
  settleSeconds: 0.5,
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
  restsUnder: 0.7,
  restsFor: 0.35,
  staffShades: 0.45,
} as const;

export interface Settled {
  readonly seated: number;
  readonly laid: number;
  readonly setsDown: number;
}

const ON_ITS_FEET: Settled = { seated: 0, laid: 0, setsDown: 0 };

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

export interface Gliding extends OnItsCarrier {
  readonly stage: () => GliderStage;
  readonly isFlying: () => boolean;
  readonly isStowed: () => boolean;
  readonly carried: () => number;
  readonly flight: () => (FlightState & FlightReading & { readonly prone: number }) | null;
  readonly inReach: (position: Vec3) => boolean;
  readonly berth: () => { readonly spot: Vec3; readonly facing: Vec3 };
  readonly take: () => void;
  readonly turnWings: () => boolean;
  readonly turnHand: () => boolean;
  readonly claims: () => readonly Side[];
  readonly putAway: () => void;
  readonly hold: (body: Reached, walker: WalkerState, seconds: number, resting?: Settled) => Reached;
  readonly footing: () => Vec3;
  readonly grasp: (body: Reached, seconds: number) => Reached;
  readonly leavesGround: (walker: WalkerState, land: Ground) => boolean;
  readonly fly: (walker: WalkerState, ask: FlyerAsk, wind: Vec3, land: Ground, seconds: number) => Glide;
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

export function onTheBack(body: BodyPose, seated = 0, laid = 0): Placed {
  const chest = frameOf(body, 'chest');
  const { at: stands, seated: sits, laid: lies } = GLIDING.back;
  const down = Math.abs(laid);
  const leans = GLIDING.back.lean + (sits.lean - GLIDING.back.lean) * seated;
  const lean = leans + (lies.lean - leans) * down;
  const at = mix(stands, [Math.sign(laid) * lies.at[0], lies.at[1], lies.at[2]], down);
  const local = ([x, y, z]: Vec3): Vec3 => add(add(scale(chest.right, x), scale(chest.up, y)), scale(chest.forward, z));
  const head = local([Math.sin(lean), Math.cos(lean), 0]);
  return { turn: staffTurn(head, scale(chest.forward, -1)), at: add(add(body.chest, local(at)), scale(head, sits.slides * seated * (1 - down))) };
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

export function onTheFloorBeside(body: BodyPose, walker: WalkerState): Placed {
  const { aside, clears } = GLIDING.setDown;
  const up = normalize(walker.position);
  const beneath = add(body.pelvis, scale(up, length(walker.position) - dot(body.pelvis, up)));
  return { turn: staffTurn(walker.forward, up), at: add(beneath, add(scale(cross(up, walker.forward), aside), scale(up, GLIDER.casing + clears))) };
}

export function overhead(body: BodyPose, walker: WalkerState): Placed {
  const up = normalize(walker.position);
  const { at: [x, y, z], nose } = GLIDING.overhead;
  const between = scale(add(body.shoulderL, body.shoulderR), 0.5);
  const offset = add(add(scale(cross(up, walker.forward), x), scale(up, y)), scale(walker.forward, z));
  return { turn: staffTurn(add(scale(walker.forward, Math.cos(nose)), scale(up, Math.sin(nose))), up), at: add(between, offset) };
}

const placedBetween = (from: Placed, to: Placed, share: number): Placed => ({ turn: blendedTurn([from.turn, to.turn], [1 - share, share]), at: mix(from.at, to.at, share) });

const headOf = ({ turn }: Placed): Vec3 => rotateByQuaternion(turn, [0, 0, 1]);

export function settingDown(body: BodyPose, walker: WalkerState, share: number): Placed {
  const { toHand, toFloor, swingsOut, clears } = GLIDING.setDown;
  const up = normalize(walker.position);
  const [drawn, lowered] = [eased(share, ...toHand), eased(share, ...toFloor)];
  const { turn, at } = placedBetween(placedBetween(onTheBack(body), inTheHand(body, walker), drawn), onTheFloorBeside(body, walker), lowered);
  const reach = Math.abs(dot(headOf({ turn, at }), up)) * GLIDER.head;
  const over = dot(at, up) - length(walker.position) - reach - GLIDER.casing - clears;
  const outward = scale(cross(up, walker.forward), swingsOut * Math.sin(Math.PI * drawn));
  return { turn, at: add(add(at, outward), scale(up, Math.max(0, -over))) };
}


export function staffGrip(placed: Placed, along: number, thumb: 'toHead' | 'toTail'): BarToHold {
  return { at: placedPoint(placed, [0, 0, along]), thumbward: scale(headOf(placed), thumb === 'toHead' ? 1 : -1), radius: GLIDER.casing };
}

function gripOn(placed: Placed, side: Side, spread: number): BarToHold {
  const { at, thumbward, radius } = barGrip(sideSign(side), spread);
  return { at: placedPoint(placed, at), thumbward: rotateByQuaternion(placed.turn, thumbward), radius };
}

export interface StaffHold {
  readonly turns: ArmTurns;
  readonly along: number;
  readonly spun: number;
  readonly opens: number;
}

function heldAcross(arm: PlacedArm, spun: number): { readonly at: Vec3; readonly head: Vec3; readonly over: Vec3 } {
  const { at, thumbward } = barInHand(arm, 'R', GLIDER.casing);
  const over = normalize(orthogonalTo(arm.palm, thumbward));
  return { at, head: rotateAround(scale(thumbward, -1), over, spun), over };
}

function rollOf(placed: Placed, arm: PlacedArm, spun: number): number {
  const { over } = heldAcross(arm, spun);
  const head = headOf(placed);
  const base = normalize(orthogonalTo(over, head));
  const shown = rotateByQuaternion(placed.turn, [0, 1, 0]);
  return Math.atan2(dot(head, cross(base, shown)), dot(base, shown));
}

export function staffInHand(arm: PlacedArm, { along, spun }: Pick<StaffHold, 'along' | 'spun'>, roll = 0): Placed {
  const { at, head, over } = heldAcross(arm, spun);
  return { turn: staffTurn(head, rotateAround(over, head, roll)), at: sub(at, scale(head, along)) };
}

export function staffHoldAt(carried: number, isPassing: boolean, body: BodyPose, walker: WalkerState, seated = 0): StaffHold {
  const { back, hand, overhead: over, drawn, raised, loosens } = GLIDING;
  const { overTheShoulder, lifted, aside, carrying, overhead: easyOverhead } = GLIDER_ARMS;
  const holding = (placed: Placed, along: number, thumb: 'toHead' | 'toTail', easy: ArmTurns): ArmTurns => turnsHolding(body, 'R', staffGrip(placed, along, thumb), easy);
  const grabbed = (): ArmTurns => holding(onTheBack(body, seated), back.grips, 'toTail', overTheShoulder);
  const aloft = (): ArmTurns => holding(overhead(body, walker), over.grips, 'toTail', easyOverhead);
  const carries = (): ArmTurns => holding(inTheHand(body, walker), hand.grips, 'toHead', carrying);
  const loose = (share: number): number => Math.sin(Math.PI * share);
  if (carried <= drawn.lifts[0]) return { turns: grabbed(), along: back.grips, spun: 0, opens: 0 };
  if (carried >= 1 + raised.lifts[1]) return { turns: aloft(), along: over.grips, spun: 0, opens: 0 };
  if (isPassing) {
    const share = eased(carried, drawn.lifts[0], 1 + raised.lifts[1]);
    return { turns: onTheWay(grabbed(), lifted, aloft(), share), along: back.grips + (over.grips - back.grips) * share, spun: 0, opens: loosens * loose(share) };
  }
  if (carried <= 1) {
    const [lifts, spins, settles] = [eased(carried, ...drawn.lifts), eased(carried, ...drawn.spins), eased(carried, ...drawn.settles)];
    const turns = settles > 0 ? mixedTurns(aside, carries(), settles) : lifts < 1 ? onTheWay(grabbed(), lifted, aside, lifts) : aside;
    return { turns, along: back.grips + (hand.grips - back.grips) * lifts, spun: Math.PI * spins, opens: Math.max(loosens * loose(lifts), loose(spins)) };
  }
  const [out, spins, lifts] = [eased(carried - 1, ...raised.swingsOut), eased(carried - 1, ...raised.spins), eased(carried - 1, ...raised.lifts)];
  const turns = out < 1 ? mixedTurns(carries(), aside, out) : lifts > 0 ? onTheWay(aside, lifted, aloft(), lifts) : aside;
  return { turns, along: hand.grips + (over.grips - hand.grips) * lifts, spun: Math.PI * (1 - spins), opens: Math.max(loose(spins), loosens * loose(lifts)) };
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
  let isPassing = false;
  let staffHold: StaffHold | null = null;
  let grasped: ArmHolds = { L: null, R: null };
  let settling: { readonly from: Placed; readonly stood: Vec3; readonly spent: number } | null = null;

  const goFor = (goal: number, hurried: boolean): void => {
    if (goal === CARRIED.hand) isPassing = false;
    else if (goal === CARRIED.open ? carried < 1 : carried > 1) isPassing = true;
    else if (carried === CARRIED.hand || carried === CARRIED.back) isPassing = false;
    [wish, isHurried, restedFor] = [goal, hurried, 0];
  };
  const feetAboveAt = (at: Vec3, land: Ground): number => {
    const floor = Math.max(land.under(normalize(at)).radius, (land.sea ?? -Infinity) - GLIDING.touchesWater);
    return length(at) - GLIDING_POSE.feetBelow - floor;
  };
  const moveOn = (seconds: number): void => {
    const span = carried > 1 || (carried === 1 && wish > 1) ? GLIDING.openSeconds : isPassing ? GLIDING.drawSeconds : GLIDING.spinSeconds;
    const next = toward(carried, wish, (seconds / span) * (isHurried ? GLIDING.hurries : 1));
    carried = (carried - 1) * (next - 1) < 0 ? 1 : next;
  };
  const walkerUnder = (walker: WalkerState, flying: FlightState): WalkerState => {
    const up = normalize(flying.at);
    const speed = length(tangentPart(flying.velocity, up));
    return { ...walker, position: sub(flying.at, scale(up, GLIDING_POSE.feetBelow)), forward: normalize(tangentPart(flying.nose, up)), speed, fallSpeed: -dot(flying.velocity, up), blocked: false, grounded: false, slope: 0, sideSlope: 0, slide: 0, swim: 0, wading: 0, air: 1, airJumps: 0, jumpHeld: true, feat: 'none', featProgress: 0, ledge: null, landing: null };
  };

  const letGo = (): void => {
    [staffHold, grasped, settling] = [null, { L: null, R: null }, null];
  };
  const shownHold = (wanted: StaffHold, seconds: number): StaffHold => {
    if (!staffHold) return wanted;
    return {
      turns: turnedToward(staffHold.turns, wanted.turns, seconds),
      along: toward(staffHold.along, wanted.along, GLIDING.slidesPerSecond * seconds),
      spun: toward(staffHold.spun, wanted.spun, GLIDING.spinsPerSecond * seconds),
      opens: wanted.opens,
    };
  };
  const settled = (goal: Placed, walker: WalkerState, seconds: number): Placed => {
    if (!settling) return goal;
    const spent = settling.spent + seconds / GLIDING.settleSeconds;
    const { from, stood } = settling;
    settling = spent < 1 ? { ...settling, spent } : null;
    return placedBetween({ turn: from.turn, at: add(from.at, sub(walker.position, stood)) }, goal, eased(spent));
  };
  const barHold = (body: BodyPose, side: Side, spread: number, share: number, seconds: number): ArmHold | null => {
    if (share <= 0) return null;
    const bar = gripOn(placed, side, spread);
    const before = grasped[side];
    const wanted = turnsHolding(body, side, bar, mixedTurns(GLIDER_ARMS.onTheBar, GLIDER_ARMS.onTheBarLying, prone));
    return { turns: before ? turnedToward(before.turns, wanted, seconds) : wanted, share, shape: gripAround(bar.radius).shape, opens: 0 };
  };
  const settingHold = (body: BodyPose, share: number, seconds: number): ArmHold | null => {
    const { grasps, letsGo } = GLIDING.setDown;
    const holds = eased(share, ...grasps) * (1 - eased(share, ...letsGo));
    if (holds <= 0) return null;
    const grip = staffGrip(placed, GLIDING.hand.grips, 'toHead');
    const wanted = turnsHolding(body, 'R', grip, GLIDER_ARMS.carrying);
    return { turns: grasped.R ? turnedToward(grasped.R.turns, wanted, seconds) : wanted, share: holds, shape: gripAround(grip.radius).shape, opens: 0 };
  };
  const withStaff = (body: Reached, walker: WalkerState, seated: number, seconds: number): Reached => {
    const { pose } = body;
    const lifts = carried - 1;
    const onBar = { L: eased(lifts, ...GLIDING.swaps.L), R: eased(lifts, ...GLIDING.swaps.R) };
    const share = eased(carried, 0, GLIDING.reachesFor);
    if (onBar.R >= 1) staffHold = null;
    else staffHold = shownHold(staffHoldAt(carried, isPassing, pose, walker, seated), seconds);
    const above = eased(lifts, ...GLIDING.isOverhead);
    if (carried <= GLIDING.reachesFor) placed = onTheBack(pose, seated);
    else if (above >= 1 || !staffHold) placed = settled(overhead(pose, walker), walker, seconds);
    else {
      const arm = armOf(pose, 'R', staffHold.turns);
      const [lies, flies] = [onTheBack(pose, seated), overhead(pose, walker)];
      const rolls = eased(carried, GLIDING.drawn.lifts[0], 1 + GLIDING.raised.lifts[1]);
      const [lying, level] = [rollOf(lies, arm, staffHold.spun), rollOf(flies, arm, staffHold.spun)];
      const held = staffInHand(arm, staffHold, lying + (level - lying) * rolls);
      const leaves = eased(carried, GLIDING.reachesFor, GLIDING.letsGoBy);
      placed = leaves < 1 ? placedBetween(lies, held, leaves) : above > 0 ? placedBetween(held, flies, above) : held;
    }
    const spread = spreadOf(carried);
    const left = barHold(pose, 'L', spread, onBar.L, seconds);
    const bar = onBar.R > 0 ? turnsHolding(pose, 'R', gripOn(placed, 'R', spread), GLIDER_ARMS.onTheBar) : null;
    const wanted = bar ? (staffHold ? mixedTurns(staffHold.turns, bar, onBar.R) : bar) : staffHold!.turns;
    const before = grasped.R;
    const right: ArmHold = { turns: before ? turnedToward(before.turns, wanted, seconds) : wanted, share, shape: gripAround(onBar.R > 0.5 ? gripOn(placed, 'R', spread).radius : GLIDER.casing).shape, opens: Math.max(staffHold?.opens ?? 0, Math.sin(Math.PI * onBar.R)) };
    grasped = { L: left, R: right };
    return withArmsHolding(body, grasped);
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
    isStowed: () => taking === null && state === null && (!isOwned || (carried === CARRIED.back && wish === CARRIED.back)),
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
    claims: () => (taking !== null || (isOwned && (wish === CARRIED.open || state !== null)) ? BOTH_HANDS : isOwned && wish === CARRIED.hand ? handOf('staff') : NO_HANDS),
    putAway: () => {
      if (isOwned && wish !== CARRIED.back) goFor(CARRIED.back, true);
    },
    hold: (body, walker, seconds, { seated, laid, setsDown } = ON_ITS_FEET) => {
      isHidden = false;
      if (taking !== null) {
        taking += seconds / GLIDING.takeSeconds;
        const lifted = eased(taking, 0.45, 1);
        placed = placedBetween(standing!, inTheHand(body.pose, walker), lifted);
        const wanted = turnsHolding(body.pose, 'R', staffGrip(placed, GLIDING.hand.grips, 'toHead'), GLIDER_ARMS.carrying);
        const turns = grasped.R ? turnedToward(grasped.R.turns, wanted, seconds) : wanted;
        grasped = { L: null, R: { turns, share: eased(taking, 0, 0.42), shape: gripAround(GLIDER.casing).shape, opens: 0 } };
        if (taking >= 1) {
          staffHold = { turns, along: GLIDING.hand.grips, spun: Math.PI, opens: 0 };
          [taking, isOwned, carried] = [null, true, CARRIED.hand];
          goFor(CARRIED.open, false);
        }
        return withArmsHolding(body, grasped);
      }
      if (!isOwned) return body;
      const isBusy = swimming(walker) || walker.slide > 0.2 || walker.ledge !== null || walker.hold !== null || isDown(walker.landing);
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
      if (carried <= 0) {
        placed = setsDown > 0 ? settingDown(body.pose, walker, setsDown) : onTheBack(body.pose, seated, laid);
        staffHold = null;
        grasped = { L: null, R: setsDown > 0 ? settingHold(body.pose, setsDown, seconds) : null };
        return withArmsHolding(body, grasped);
      }
      return withStaff(body, walker, seated, seconds);
    },
    footing: () => sub(placed.at, scale(normalize(placed.at), GLIDING_POSE.feetBelow)),
    grasp: (body, seconds) => {
      const spread = spreadOf(carried);
      staffHold = null;
      grasped = Object.fromEntries(SIDES.map((side) => [side, barHold(body.pose, side, spread, Math.min(1, (grasped[side]?.share ?? 0) + GLIDING.graspsPerSecond * seconds), seconds)])) as unknown as ArmHolds;
      return withArmsHolding(body, grasped);
    },
    leavesGround: (walker, land) => {
      if (state || !isOwned || wish !== CARRIED.open || carried - 1 < GLIDING.fliesFrom || walker.grounded || walker.ledge !== null || walker.hold !== null || isDown(walker.landing) || swimming(walker)) return false;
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
      moveOn(seconds);
      const spread = spreadOf(carried);
      const up = normalize(before.at);
      flownFor += seconds;
      const below = feetAboveAt(before.at, land);
      const ahead = feetAboveAt(add(before.at, scale(before.velocity, GLIDING.looksAhead)), land) + dot(before.velocity, up) * -GLIDING.looksAhead;
      const feetAbove = Math.min(below, Math.max(ahead, below - 1.5));
      const groundFalls = clamp((ahead - below) / GLIDING.looksAhead, 0, GLIDING.followsDown);
      const air = add(wind, scale(up, ridgeLift(before.at, wind, below, land)));
      const gravity = gravityOf(land, before.at);
      const next = stepFlight(before, ask, { wind: air, feetAbove, prone, groundFalls, gravity, spread: Math.max(GLIDING.deploysAtLeast, spread) }, seconds);
      reading = readingOf(next, air, gravity);
      const landing = guidedShare(feetAbove, reading.sink, gravity);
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
      if (hasLanded) [state, settling] = [null, { from: placed, stood: walkerUnder(walker, next).position, spent: 0 }];
      return { ...reached, walker: walkerUnder(walker, next), hasLanded, effort: 0.16 + 0.2 * Math.abs(ask.bank) + 0.2 * Math.max(0, -ask.pitch) };
    },
    carry: (passage) => {
      if (!isOwned) return;
      placed = { turn: carriedTurning(placed.turn, passage), at: passage.point(placed.at) };
      state = state && { ...state, at: passage.point(state.at), velocity: passage.direction(state.velocity), nose: normalize(passage.direction(state.nose)) };
    },
    abandon: (body) => {
      [state, taking] = [null, null];
      letGo();
      if (!isOwned) {
        if (standing) placed = standing;
        return;
      }
      [carried, wish, isHurried, prone] = [0, CARRIED.back, false, 0];
      placed = onTheBack(body);
    },
    isCarried: () => isOwned && taking === null,
    keep: () => {
      const kept = { isOwned, taking, carried, wish, isHurried, placed, state, reading, prone, sway, flownFor, restedFor, hasFlown, mayDive, spin, isHidden, isPassing, staffHold, grasped, settling };
      return () => {
        ({ isOwned, taking, carried, wish, isHurried, placed, state, reading, prone, sway, flownFor, restedFor, hasFlown, mayDive, spin, isHidden, isPassing, staffHold, grasped, settling } = kept);
      };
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
