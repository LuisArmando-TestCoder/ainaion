/** @central The one owner of every hand that lies on a surface. What a hand might want there is told by sources, small behaviours such as holding a rail, bracing, fending off and brushing, each of which only wishes: which limb, where, on what surface and how hard. This decides which wish a limb follows, by PURPOSES in their order, and alone moves it: it reaches out and lets go on a spring, lifts off and arcs over to a new place instead of sliding there, and lies exactly where it was put while its purpose bears weight. A hand that `rises` sets out from where it hangs, goes up beside the edge and only then over it, and is taken along by the walking body until it lands. A hand that `slips` is dragged by friction: it clings to the wall as the body goes on, trails behind by as much as the drag allows, and follows. Every finger feels for the surface under it by itself and rests on it. What lies on something that moves, as the edge of a boat, is taken along by as much as the wish says it has `moved`. The arm is moved by its joints and never faster than a person's, and what lets go eases back from where it was, so nothing here can flicker. Hands that hold something else are left alone. All places are points of the world and no direction counts as up, so the same wishes serve a body that floats. TOUCHING and PURPOSES are the measures of a grown person; `createTouching` takes any others, and the build of the body. */
import { type Build, FIGURE, SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { clearedArm, laidArm, mixedTurns, pressedArm, type ArmTurns, type HandLie, type PalmPress, type PlacedArm, type Wall } from '../body/arm-joints.ts';
import { reachOfFinger, restingHand, type FingerDepths } from '../body/finger-rest.ts';
import { frameOf, toLocal, type Frame } from '../body/frames.ts';
import { FINGERS, HAND_REST, type Finger } from '../body/hand-rig.ts';
import { WRIST_AT_REST } from '../body/hands.ts';
import { armAtRest, armOf, type SwingingArm, swungBy, swungToward, turnedToward, turnsOf, withArmsHolding, type ArmHold } from '../anim/holding.ts';
import type { Reached } from '../anim/reaching.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { cushioned } from '../math/cushion.ts';
import type { Loosened } from '../math/loosened.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from '../world/noise.ts';
import type { Passage } from '../world/portal.ts';
import { alongSurface, createFeel, gapToward, metresOver, solidIn, type Feel, type Solid, type SurfacePoint } from './surface.ts';
import type { Ground, WalkerState } from './walker.ts';

export type LimbEnd = 'handL' | 'handR';
export type Purpose = 'grip' | 'stroke' | 'fend' | 'brace' | 'brush';

export interface TouchWish {
  readonly limb: LimbEnd;
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly press: number;
  readonly purpose: Purpose;
  readonly fingers?: Vec3;
  readonly face?: Wall;
  readonly moved?: Vec3;
}

export interface HeldTouch {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly purpose: Purpose;
  readonly press: number;
  readonly share: number;
  readonly miss: number;
  readonly isStepping: boolean;
}

export interface Feeling {
  readonly pose: BodyPose;
  readonly walker: WalkerState;
  readonly seconds: number;
  readonly feel: Feel;
  readonly held: (limb: LimbEnd) => HeldTouch | null;
  readonly isFree: (limb: LimbEnd) => boolean;
  readonly wristFor: (lying: Lying, purpose: Purpose) => Vec3;
}

export interface TouchSource {
  readonly wishes: (feeling: Feeling) => readonly TouchWish[];
  readonly keep: () => Restore;
  readonly carry: (passage: Passage) => void;
}

interface PurposeLook {
  readonly slips: boolean;
  readonly over: number;
  readonly pivots: boolean;
  readonly rises: boolean;
  readonly reaches: Motion;
  readonly steps: { readonly least: number; readonly perMetre: number };
  readonly quickest: number;
  readonly quickening: number;
  readonly standingTakes: number;
}

export type Purposes = Readonly<Record<Purpose, PurposeLook>>;

export const PURPOSES: Purposes = {
  grip: { slips: false, pivots: false, rises: true, steps: { least: 0.26, perMetre: 0.3 }, over: 0.036, reaches: { frequency: 1.9, damping: 1, response: 0 }, quickest: 14, quickening: 300, standingTakes: 1.5 },
  stroke: { slips: true, pivots: false, rises: true, steps: { least: 0.26, perMetre: 0.5 }, over: 0.04, reaches: { frequency: 1.3, damping: 1, response: 0 }, quickest: 9, quickening: 220, standingTakes: 1 },
  fend: { slips: false, pivots: false, rises: false, steps: { least: 0.26, perMetre: 0.5 }, over: 0.036, reaches: { frequency: 1.9, damping: 1, response: 0 }, quickest: 17, quickening: 300, standingTakes: 1 },
  brace: { slips: false, pivots: true, rises: false, steps: { least: 0.24, perMetre: 0.15 }, over: 0.036, reaches: { frequency: 1.9, damping: 1, response: 0 }, quickest: 14, quickening: 300, standingTakes: 2 },
  brush: { slips: true, pivots: false, rises: false, steps: { least: 0.26, perMetre: 0.5 }, over: 0.054, reaches: { frequency: 1.1, damping: 1, response: 0 }, quickest: 9, quickening: 220, standingTakes: 1 },
};

const EASY_REACH: ArmTurns = { ahead: 0.55, out: 0.55, inward: 0.5, bend: 1.35, palmDown: 0.7, toPalm: -0.6, toThumb: 0 };

const EASY_PLACES: Readonly<Record<'ahead' | 'close' | 'far', Vec3>> = { ahead: [0.42, 0, 0.1], close: [0.17, 0.05, 0], far: [0.12, 0, 0.45] };

export const TOUCHING = {
  palmAt: 0.085,
  letsGo: { frequency: 0.9, damping: 1, response: 0 },
  breaksOff: { frequency: 6, damping: 1, response: 0 },
  goesPast: 0.04,
  stays: 0.01,
  steps: { from: 0.24, lifts: 0.06, freelyBelow: 0.12, overAnEdge: { risenBy: 0.5, goesOverFrom: 0.5 } },
  drag: { metres: 0.085, varies: 0.45, everyMetres: 0.7, eases: 1.4 },
  turnsWithWall: 9,
  ridesWall: 16,
  liftsToFeel: 0.12,
  easy: EASY_REACH,
  stances: {
    sharpness: 3,
    of: [
      { place: EASY_PLACES.ahead, turns: EASY_REACH },
      { place: EASY_PLACES.close, turns: { ahead: -0.6, out: 0.45, inward: -0.9, bend: 2.1, palmDown: 0.9, toPalm: -0.6, toThumb: 0 } },
      { place: EASY_PLACES.far, turns: { ahead: 1.1, out: 0.42, inward: 1.1, bend: 0.2, palmDown: 0.95, toPalm: -0.9, toThumb: -0.35 } },
    ],
  },
  cares: { ease: 0.14, line: 2.5 },
  presses: { lying: 0.12, flying: 0.9, within: 0.3, settledWithin: 0.025 },
  freeArmTurns: 14,
  leastBend: 0.14,
  walksFrom: 0.6,
  takesOverSooner: 0.8,
  takenOver: { calmed: 0.12, lasts: 0.5 },
  stretch: { most: 0.955, cushion: 0.12 },
  lifts: { most: 0.08, pushedOut: 24, sinksBack: 12 },
  fingers: { feelsAt: 0.8, liftsToFeel: 0.03, over: 0.06, settles: [9, 13, 11, 9.5, 8] },
  othersHold: 0.5,
  freeBelow: 0.05,
} as const satisfies Record<string, number | Motion | object>;

export type TouchingMeasures = Loosened<typeof TOUCHING>;

export interface TouchingBody {
  readonly measures: TouchingMeasures;
  readonly purposes: Purposes;
  readonly build: Build;
}

const GROWN: TouchingBody = { measures: TOUCHING, purposes: PURPOSES, build: FIGURE };

export interface Lying {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly fingers: Vec3;
}

interface HandStep {
  readonly from: Lying;
  readonly ridesAlong: boolean;
  readonly spent: number;
  readonly lasts: number;
}

interface TouchingHand {
  readonly purpose: Purpose;
  readonly press: number;
  readonly lying: Lying;
  readonly place: Lying;
  readonly step: HandStep | null;
  readonly share: SecondOrder;
  readonly arm: SwingingArm;
  readonly free: ArmTurns;
  readonly depths: FingerDepths;
  readonly lift: number;
  readonly miss: number;
  readonly sinceTakenOver: number;
}

export interface Touching {
  readonly hold: (body: Reached, walker: WalkerState, around: { readonly ground: Ground; readonly isAble: boolean; readonly isAtEase?: boolean }, seconds: number) => Reached;
  readonly held: (limb: LimbEnd) => HeldTouch | null;
  readonly letGo: () => void;
  readonly carry: (passage: Passage) => void;
  readonly keep: () => Restore;
}

type Hands = Readonly<Record<Side, TouchingHand | null>>;

const EMPTY: Hands = { L: null, R: null };
const ORDER = Object.keys(PURPOSES) as readonly Purpose[];
const limbOf = (side: Side): LimbEnd => `hand${side}`;
const sideOf = (limb: LimbEnd): Side => (limb === 'handL' ? 'L' : 'R');
const shareOf = ({ share }: TouchingHand): number => Math.max(0, Math.min(1, share.value[0]));
const easedIn = (perSecond: number, seconds: number): number => 1 - Math.exp(-perSecond * seconds);

function lieOf({ at, normal, fingers }: Lying, over: number, palmAt: number): HandLie {
  const along = normalize(alongSurface(fingers, normal));
  return { wrist: add(at, sub(scale(normal, over), scale(along, palmAt))), fingers: along, palm: scale(normal, -1) };
}

const palmOf = ({ wrist, fingers }: PlacedArm, palmAt: number): Vec3 => add(wrist, scale(fingers, palmAt));
const palmOver = ({ at, normal }: Lying, over: number): Vec3 => add(at, scale(normal, over));

const lieOfArm = (arm: PlacedArm, palmAt: number): Lying => ({ at: palmOf(arm, palmAt), normal: scale(arm.palm, -1), fingers: arm.fingers });

function easeOf({ lying, flying, within }: TouchingMeasures['presses'], away: number): number {
  return lying + (flying - lying) * smoothstep(0, within, away);
}

function easyTurnsFor({ sharpness, of }: TouchingMeasures['stances'], place: Vec3, shoulder: Vec3, chest: Frame, side: Side): ArmTurns {
  const [across, up, ahead] = toLocal(chest, sub(place, shoulder));
  const nearness = of.map((stance) => (distanceBetween(stance.place, [across * sideSign(side), up, ahead]) + 1e-3) ** -sharpness);
  let weighed = 0;
  return of.reduce<ArmTurns>((blend, { turns }, index) => {
    weighed += nearness[index]!;
    return mixedTurns(blend, turns, nearness[index]! / weighed);
  }, of[0]!.turns);
}

function pressOf(lying: Lying, wall: Lying, over: number, palmAt: number): PalmPress {
  return { palmAt, at: palmOver(lying, over), fingers: normalize(alongSurface(lying.fingers, lying.normal)), palm: scale(lying.normal, -1), wall };
}

function withinReach({ measures: { stretch }, build: { limb } }: TouchingBody, lie: HandLie, shoulder: Vec3): HandLie {
  const arm = limb.upperArm + limb.forearm;
  const away = sub(lie.wrist, shoulder);
  const far = length(away);
  const reached = cushioned(far, stretch.most * arm, stretch.cushion * arm);
  return reached === far ? lie : { ...lie, wrist: add(shoulder, scale(away, reached / far)) };
}

const eased = (from: Lying, to: Lying, share: number): Lying => ({ at: mix(from.at, to.at, share), normal: normalize(mix(from.normal, to.normal, share)), fingers: normalize(mix(from.fingers, to.fingers, share)) });

function arcedOver({ lifts, overAnEdge }: TouchingMeasures['steps'], { from, spent, lasts }: HandStep, to: Lying): Lying {
  const gone = spent / lasts;
  const share = smoothstep(0, 1, gone);
  const between = eased(from, to, share);
  const below = Math.max(0, -metresOver(from.at, to));
  if (below === 0) return { ...between, at: add(between.at, scale(between.normal, Math.sin(Math.PI * share) * lifts)) };
  const risen = scale(to.normal, below * smoothstep(0, overAnEdge.risenBy, gone) + Math.sin(Math.PI * share) * lifts);
  const beneath = sub(to.at, scale(to.normal, below));
  return { ...between, at: add(mix(from.at, beneath, smoothstep(overAnEdge.goesOverFrom, 1, gone)), risen) };
}

function dragAt({ metres, varies, everyMetres }: TouchingMeasures['drag'], place: Vec3): number {
  return metres * (1 + varies * gradientNoise3(place[0] / everyMetres, place[1] / everyMetres, place[2] / everyMetres, 0));
}

function draggedBehind(drag: TouchingMeasures['drag'], before: Lying, wish: Lying, seconds: number): Vec3 {
  const most = dragAt(drag, before.at);
  const behind = alongSurface(sub(before.at, wish.at), wish.normal);
  const far = length(behind);
  const kept = most * Math.tanh(far / most);
  return far === 0 ? wish.at : add(wish.at, scale(behind, (kept / far) * Math.exp(-drag.eases * seconds)));
}

function slidOver({ liftsToFeel, turnsWithWall, ridesWall, drag }: TouchingMeasures, before: Lying, wish: Lying, feel: Feel, seconds: number): Lying {
  const dragged = draggedBehind(drag, before, wish, seconds);
  const met = feel(add(dragged, scale(wish.normal, liftsToFeel)), scale(wish.normal, -1), 2 * liftsToFeel) ?? { ...wish, at: dragged };
  const turned = easedIn(turnsWithWall, seconds);
  const normal = normalize(mix(before.normal, met.normal, turned));
  const lag = metresOver(before.at, { at: met.at, normal }) * (1 - easedIn(ridesWall, seconds));
  return { at: add(met.at, scale(normal, Math.max(0, lag))), normal, fingers: normalize(mix(before.fingers, wish.fingers, turned)) };
}

interface Turned {
  readonly place: Lying;
  readonly step: HandStep | null;
}

const carriedBy = (hand: TouchingHand, moved: Vec3): TouchingHand => {
  const along = (lying: Lying): Lying => ({ ...lying, at: add(lying.at, moved) });
  return { ...hand, lying: along(hand.lying), place: along(hand.place), step: hand.step && { ...hand.step, from: hand.step.ridesAlong ? hand.step.from : along(hand.step.from) } };
};

const unhurriedBy = ({ standingTakes }: PurposeLook, walksFrom: number, { speed }: WalkerState): number => standingTakes + (1 - standingTakes) * smoothstep(0, walksFrom, Math.abs(speed));

const riddenOn = (step: HandStep, { forward, speed }: WalkerState, seconds: number): HandStep => (step.ridesAlong ? { ...step, from: { ...step.from, at: add(step.from.at, scale(forward, speed * seconds)) } } : step);

function placedNext({ measures, purposes }: TouchingBody, hand: TouchingHand, purpose: Purpose, wish: Lying, feel: Feel, walker: WalkerState, seconds: number): Turned {
  const { steps, stays, walksFrom } = measures;
  const unhurried = unhurriedBy(purposes[purpose], walksFrom, walker);
  const { slips, pivots, rises, steps: paced } = purposes[purpose];
  const jump = distanceBetween(hand.place.at, wish.at);
  const isNewPlace = jump > (slips && purpose === hand.purpose ? steps.from : stays);
  const place = slips && !isNewPlace ? slidOver(measures, hand.place, wish, feel, seconds) : wish;
  if (shareOf(hand) < steps.freelyBelow && !pivots && !rises) return { place, step: null };
  if (isNewPlace && !hand.step?.ridesAlong) return { place, step: { from: hand.lying, ridesAlong: rises && shareOf(hand) === 0, spent: 0, lasts: unhurried * (paced.least + paced.perMetre * jump) } };
  const spent = (hand.step?.spent ?? 0) + seconds;
  return { place, step: hand.step && spent < hand.step.lasts ? { ...riddenOn(hand.step, walker, seconds), spent } : null };
}

const RESTING = Object.fromEntries(FINGERS.map((finger) => [finger, reachOfFinger(finger).least])) as FingerDepths;

function felt({ feelsAt, liftsToFeel, over }: TouchingMeasures['fingers'], isSolid: Solid, finger: Finger, { wrist, fingers, palm }: PlacedArm, side: Side): number {
  const back = scale(palm, -1);
  const thumbward = scale(cross(fingers, back), sideSign(side));
  const [root, tip] = [HAND_REST[finger][0], HAND_REST[finger][3]];
  const [along, , aside] = sub(mix(root, tip, feelsAt), WRIST_AT_REST);
  const from = add(wrist, add(add(scale(fingers, along), scale(thumbward, aside)), scale(back, liftsToFeel)));
  if (isSolid(from)) return -liftsToFeel;
  const gap = gapToward(isSolid, from, palm, reachOfFinger(finger).most + liftsToFeel);
  return gap === null ? over : gap - liftsToFeel;
}

interface FingersLaid {
  readonly depths: FingerDepths;
  readonly lift: number;
}

function fingersLaid({ fingers, lifts }: TouchingMeasures, isSolid: Solid, arm: PlacedArm, side: Side, { depths, lift }: FingersLaid, seconds: number): FingersLaid {
  const under = FINGERS.map((finger) => felt(fingers, isSolid, finger, arm, side));
  const short = Math.max(...FINGERS.map((finger, index) => reachOfFinger(finger).least - under[index]!));
  const wanted = Math.max(0, Math.min(lifts.most, lift + short));
  const settled = FINGERS.map((finger, index) => {
    const { least, most } = reachOfFinger(finger);
    const deep = Math.max(least, Math.min(most, under[index]!));
    return [finger, depths[finger] + (deep - depths[finger]) * easedIn(fingers.settles[index]!, seconds)];
  });
  return { depths: Object.fromEntries(settled) as FingerDepths, lift: lift + (wanted - lift) * easedIn(wanted > lift ? lifts.pushedOut : lifts.sinksBack, seconds) };
}

function shareNext(goesPast: number, share: SecondOrder, wanted: boolean, motion: Motion, seconds: number): SecondOrder {
  const next = stepSecondOrder(share, motion, [wanted ? 1 + goesPast : -goesPast, 0, 0], seconds);
  if (wanted && next.value[0] >= 1) return settleAt([1, 0, 0]);
  return next.value[0] <= 0 && !wanted ? settleAt([0, 0, 0]) : next;
}

export function bestWish(wishes: readonly TouchWish[], limb: LimbEnd): TouchWish | undefined {
  return ORDER.flatMap((purpose) => wishes.filter((wish) => wish.limb === limb && wish.purpose === purpose))[0];
}

const holdOf = (hand: TouchingHand | null, freedom: number): ArmHold | null => hand && { turns: hand.arm.turns, share: shareOf(hand) * freedom, shape: restingHand(hand.depths), opens: 0, from: hand.free };

export function createTouching(sources: readonly TouchSource[], own: Partial<TouchingBody> = {}): Touching {
  const by: TouchingBody = { ...GROWN, ...own };
  const { measures, purposes, build: { limb } } = by;
  const { palmAt } = measures;
  const wristFor = (lying: Lying, purpose: Purpose): Vec3 => lieOf(lying, purposes[purpose].over, palmAt).wrist;
  let hands: Hands = EMPTY;

  const held = (limb: LimbEnd): HeldTouch | null => {
    const hand = hands[sideOf(limb)];
    return hand && { at: hand.place.at, normal: hand.place.normal, purpose: hand.purpose, press: hand.press, share: shareOf(hand), miss: hand.miss, isStepping: hand.step !== null };
  };

  const taken = (body: Reached, side: Side, wish: TouchWish): TouchingHand => {
    const wished: Lying = { at: wish.at, normal: wish.normal, fingers: wish.fingers ?? sub(body.pose.neck, body.pose.pelvis) };
    const free = turnsOf(body, side);
    const { pivots, rises } = purposes[wish.purpose];
    const lying = pivots || rises ? lieOfArm(armOf(body.pose, side, free, limb), palmAt) : wished;
    return { purpose: wish.purpose, press: wish.press, lying, place: lying, step: null, share: settleAt([0, 0, 0]), arm: armAtRest(free), free, depths: RESTING, lift: 0, miss: Infinity, sinceTakenOver: Infinity };
  };

  const laid = (body: Reached, side: Side, before: TouchingHand, wish: TouchWish, isSolid: Solid, feel: Feel, walker: WalkerState, seconds: number): TouchingHand => {
    const hand = wish.moved ? carriedBy(before, wish.moved) : before;
    const { over: clearance, pivots, reaches, quickest, quickening } = purposes[wish.purpose];
    const over = clearance + hand.lift;
    const wished: Lying = { at: wish.at, normal: wish.normal, fingers: wish.fingers ?? hand.place.fingers };
    const unhurried = unhurriedBy(purposes[wish.purpose], measures.walksFrom, walker);
    const { place, step } = placedNext(by, hand, wish.purpose, wished, feel, walker, seconds);
    const lying = step ? arcedOver(measures.steps, step, place) : place;
    const shoulder = body.pose[`shoulder${side}`];
    const search = { chest: frameOf(body.pose, 'chest'), shoulder, side, easy: measures.easy, from: hand.arm.turns, leastBend: measures.leastBend, limb };
    const sought = pivots ? pressedArm({ ...search, easy: easyTurnsFor(measures.stances, place.at, shoulder, search.chest, side), ease: easeOf(measures.presses, distanceBetween(lying.at, place.at)), press: pressOf(lying, place, over, palmAt), isSettled: step === null && hand.miss < measures.presses.settledWithin }) : laidArm({ ...search, ...measures.cares, brink: wish.face && { face: wish.face, top: place }, lie: withinReach(by, lieOf(lying, over, palmAt), shoulder) });
    const sinceTakenOver = step === null && hand.purpose !== wish.purpose && Number.isFinite(hand.miss) ? 0 : hand.sinceTakenOver + seconds;
    const { calmed, lasts } = measures.takenOver;
    const calm = calmed + (1 - calmed) * smoothstep(0, lasts, sinceTakenOver);
    const swung = swungToward(hand.arm, sought, seconds, { quickest: quickest / unhurried, quickening: quickening * calm });
    const arm = pivots ? swungBy(hand.arm, clearedArm(search, swung.turns, { at: place.at, normal: place.normal }), seconds) : swung;
    const placed = armOf(body.pose, side, arm.turns, limb);
    return {
      purpose: wish.purpose,
      press: wish.press,
      lying,
      place,
      step,
      share: shareNext(measures.goesPast, hand.share, true, { ...reaches, frequency: reaches.frequency / unhurried ** measures.takesOverSooner }, seconds),
      arm,
      free: hand.free,
      ...fingersLaid(measures, isSolid, placed, side, hand, seconds),
      miss: pivots ? distanceBetween(palmOf(placed, palmAt), palmOver(place, over)) : distanceBetween(placed.wrist, lieOf(place, over, palmAt).wrist),
      sinceTakenOver,
    };
  };

  const lettingGo = (hand: TouchingHand, motion: Motion, seconds: number): TouchingHand | null => {
    const share = shareNext(measures.goesPast, hand.share, false, motion, seconds);
    return share.value[0] <= 0 ? null : { ...hand, press: 0, step: null, share };
  };

  return {
    hold: (body, walker, { ground, isAble, isAtEase = isAble }, seconds) => {
      const isSolid = solidIn(ground);
      const feel = createFeel(isSolid);
      const isFree = (limb: LimbEnd): boolean => body.hands[sideOf(limb)].held < measures.freeBelow;
      const wishes = isAble ? sources.flatMap((source) => source.wishes({ pose: body.pose, walker, seconds, feel, held, isFree, wristFor })) : [];
      const next = SIDES.map((side) => {
        const before = hands[side];
        const hand = before && { ...before, free: turnedToward(before.free, turnsOf(body, side), seconds, measures.freeArmTurns) };
        const wish = isFree(limbOf(side)) ? bestWish(wishes, limbOf(side)) : undefined;
        if (wish) return [side, laid(body, side, hand ?? taken(body, side, wish), wish, isSolid, feel, walker, seconds)] as const;
        return [side, hand && lettingGo(hand, isAtEase ? measures.letsGo : measures.breaksOff, seconds)] as const;
      });
      hands = Object.fromEntries(next) as unknown as Hands;
      if (hands.L === null && hands.R === null) return body;
      const freedom = (side: Side): number => 1 - smoothstep(0, measures.othersHold, body.hands[side].held);
      return withArmsHolding(body, { L: holdOf(hands.L, freedom('L')), R: holdOf(hands.R, freedom('R')) }, limb);
    },
    held,
    letGo: () => {
      hands = EMPTY;
    },
    carry: (passage) => {
      const through = ({ at, normal, fingers }: Lying): Lying => ({ at: passage.point(at), normal: normalize(passage.direction(normal)), fingers: normalize(passage.direction(fingers)) });
      const carried = (hand: TouchingHand | null): TouchingHand | null => hand && { ...hand, lying: through(hand.lying), place: through(hand.place), step: hand.step && { ...hand.step, from: through(hand.step.from) } };
      hands = { L: carried(hands.L), R: carried(hands.R) };
      sources.forEach((source) => source.carry(passage));
    },
    keep: () => {
      const kept = hands;
      const restores = sources.map((source) => source.keep());
      return () => {
        hands = kept;
        restores.forEach((restore) => restore());
      };
    },
  };
}

export const carriedSurface = ({ at, normal, gap }: SurfacePoint, passage: Passage): SurfacePoint => ({ at: passage.point(at), normal: normalize(passage.direction(normal)), gap });
