/** @central The one owner of every hand that lies on a surface. What a hand might want there is told by sources, small behaviours such as bracing, fending off and brushing, each of which only wishes: which limb, where, on what surface and how hard. This decides which wish a limb follows, by PURPOSES in their order, and alone moves it: it reaches out and lets go on a spring, lifts off and arcs over to a new place instead of sliding there, and lies exactly where it was put while its purpose bears weight. A hand that `slips` is dragged by friction: it clings to the wall as the body goes on, trails behind by as much as the drag allows, and follows. Every finger feels for the surface under it by itself and rests on it. The arm is moved by its joints and never faster than a person's, and what lets go eases back from where it was, so nothing here can flicker. Hands that hold something else are left alone. All places are points of the world and no direction counts as up, so the same wishes serve a body that floats. */
import { LIMB, SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { laidArm, type ArmTurns, type HandLie, type PlacedArm } from '../body/arm-joints.ts';
import { reachOfFinger, restingHand, type FingerDepths } from '../body/finger-rest.ts';
import { frameOf } from '../body/frames.ts';
import { FINGERS, HAND_REST, type Finger } from '../body/hand-rig.ts';
import { WRIST_AT_REST } from '../body/hands.ts';
import { armAtRest, armOf, type SwingingArm, swungToward, turnedToward, turnsOf, withArmsHolding, type ArmHold } from '../anim/holding.ts';
import type { Reached } from '../anim/reaching.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { cushioned } from '../math/cushion.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from '../world/noise.ts';
import type { Passage } from '../world/portal.ts';
import { alongSurface, createFeel, gapToward, metresOver, solidIn, type Feel, type Solid, type SurfacePoint } from './surface.ts';
import type { Ground, WalkerState } from './walker.ts';

export type LimbEnd = 'handL' | 'handR';
export type Purpose = 'fend' | 'brace' | 'brush';

export interface TouchWish {
  readonly limb: LimbEnd;
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly press: number;
  readonly purpose: Purpose;
  readonly fingers?: Vec3;
}

export interface HeldTouch {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly purpose: Purpose;
  readonly press: number;
  readonly share: number;
  readonly miss: number;
}

export interface Feeling {
  readonly pose: BodyPose;
  readonly walker: WalkerState;
  readonly seconds: number;
  readonly feel: Feel;
  readonly held: (limb: LimbEnd) => HeldTouch | null;
  readonly isFree: (limb: LimbEnd) => boolean;
}

export interface TouchSource {
  readonly wishes: (feeling: Feeling) => readonly TouchWish[];
  readonly keep: () => Restore;
  readonly carry: (passage: Passage) => void;
}

interface PurposeLook {
  readonly slips: boolean;
  readonly over: number;
  readonly reaches: Motion;
  readonly quickest: number;
  readonly quickening: number;
}

export const PURPOSES: Readonly<Record<Purpose, PurposeLook>> = {
  fend: { slips: false, over: 0.036, reaches: { frequency: 1.9, damping: 1, response: 0 }, quickest: 17, quickening: 300 },
  brace: { slips: false, over: 0.036, reaches: { frequency: 1.5, damping: 1, response: 0 }, quickest: 10, quickening: 220 },
  brush: { slips: true, over: 0.054, reaches: { frequency: 1.1, damping: 1, response: 0 }, quickest: 9, quickening: 220 },
};

export const TOUCHING = {
  palmAt: 0.085,
  letsGo: { frequency: 0.9, damping: 1, response: 0 },
  breaksOff: { frequency: 6, damping: 1, response: 0 },
  goesPast: 0.04,
  stays: 0.01,
  steps: { from: 0.24, lifts: 0.06, least: 0.26, perMetre: 0.5, freelyBelow: 0.12 },
  drag: { metres: 0.085, varies: 0.45, everyMetres: 0.7, eases: 1.4 },
  turnsWithWall: 9,
  ridesWall: 16,
  liftsToFeel: 0.12,
  easy: { ahead: 0.55, out: 0.55, inward: 0.5, bend: 1.35, palmDown: 0.7, toPalm: -0.6, toThumb: 0 },
  cares: { ease: 0.14, line: 2.5 },
  freeArmTurns: 14,
  leastBend: 0.14,
  stretch: { most: 0.955, cushion: 0.12 },
  lifts: { most: 0.08, pushedOut: 24, sinksBack: 12 },
  fingers: { feelsAt: 0.8, liftsToFeel: 0.03, over: 0.06, settles: [9, 13, 11, 9.5, 8] },
  othersHold: 0.5,
  freeBelow: 0.05,
} as const satisfies Record<string, number | Motion | object>;

export interface Lying {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly fingers: Vec3;
}

interface HandStep {
  readonly from: Lying;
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
}

export interface Touching {
  readonly hold: (body: Reached, walker: WalkerState, around: { readonly ground: Ground; readonly isAble: boolean }, seconds: number) => Reached;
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

function lieOf({ at, normal, fingers }: Lying, over: number): HandLie {
  const along = normalize(alongSurface(fingers, normal));
  return { wrist: add(at, sub(scale(normal, over), scale(along, TOUCHING.palmAt))), fingers: along, palm: scale(normal, -1) };
}

export const wristFor = (lying: Lying, purpose: Purpose): Vec3 => lieOf(lying, PURPOSES[purpose].over).wrist;

function withinReach(lie: HandLie, shoulder: Vec3): HandLie {
  const arm = LIMB.upperArm + LIMB.forearm;
  const away = sub(lie.wrist, shoulder);
  const far = length(away);
  const reached = cushioned(far, TOUCHING.stretch.most * arm, TOUCHING.stretch.cushion * arm);
  return reached === far ? lie : { ...lie, wrist: add(shoulder, scale(away, reached / far)) };
}

const keptBent = (turns: ArmTurns): ArmTurns => ({ ...turns, bend: Math.max(turns.bend, TOUCHING.leastBend) });

const eased = (from: Lying, to: Lying, share: number): Lying => ({ at: mix(from.at, to.at, share), normal: normalize(mix(from.normal, to.normal, share)), fingers: normalize(mix(from.fingers, to.fingers, share)) });

function arcedOver({ from, spent, lasts }: HandStep, to: Lying): Lying {
  const share = smoothstep(0, lasts, spent);
  const over = eased(from, to, share);
  return { ...over, at: add(over.at, scale(over.normal, Math.sin(Math.PI * share) * TOUCHING.steps.lifts)) };
}

function dragAt(place: Vec3): number {
  const { metres, varies, everyMetres } = TOUCHING.drag;
  return metres * (1 + varies * gradientNoise3(place[0] / everyMetres, place[1] / everyMetres, place[2] / everyMetres, 0));
}

function draggedBehind(before: Lying, wish: Lying, seconds: number): Vec3 {
  const most = dragAt(before.at);
  const behind = alongSurface(sub(before.at, wish.at), wish.normal);
  const far = length(behind);
  const kept = most * Math.tanh(far / most);
  return far === 0 ? wish.at : add(wish.at, scale(behind, (kept / far) * Math.exp(-TOUCHING.drag.eases * seconds)));
}

function slidOver(before: Lying, wish: Lying, feel: Feel, seconds: number): Lying {
  const { liftsToFeel, turnsWithWall, ridesWall } = TOUCHING;
  const dragged = draggedBehind(before, wish, seconds);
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

function placedNext(hand: TouchingHand, purpose: Purpose, wish: Lying, feel: Feel, seconds: number): Turned {
  const { steps, stays } = TOUCHING;
  const { slips } = PURPOSES[purpose];
  const jump = distanceBetween(hand.place.at, wish.at);
  const isNewPlace = jump > (slips && purpose === hand.purpose ? steps.from : stays);
  const place = slips && !isNewPlace ? slidOver(hand.place, wish, feel, seconds) : wish;
  if (shareOf(hand) < steps.freelyBelow) return { place, step: null };
  if (isNewPlace) return { place, step: { from: hand.lying, spent: 0, lasts: steps.least + steps.perMetre * jump } };
  const spent = (hand.step?.spent ?? 0) + seconds;
  return { place, step: hand.step && spent < hand.step.lasts ? { ...hand.step, spent } : null };
}

const RESTING = Object.fromEntries(FINGERS.map((finger) => [finger, reachOfFinger(finger).least])) as FingerDepths;

function felt(isSolid: Solid, finger: Finger, { wrist, fingers, palm }: PlacedArm, side: Side): number {
  const { feelsAt, liftsToFeel, over } = TOUCHING.fingers;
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

function fingersLaid(isSolid: Solid, arm: PlacedArm, side: Side, { depths, lift }: FingersLaid, seconds: number): FingersLaid {
  const { fingers, lifts } = TOUCHING;
  const under = FINGERS.map((finger) => felt(isSolid, finger, arm, side));
  const short = Math.max(...FINGERS.map((finger, index) => reachOfFinger(finger).least - under[index]!));
  const wanted = Math.max(0, Math.min(lifts.most, lift + short));
  const settled = FINGERS.map((finger, index) => {
    const { least, most } = reachOfFinger(finger);
    const deep = Math.max(least, Math.min(most, under[index]!));
    return [finger, depths[finger] + (deep - depths[finger]) * easedIn(fingers.settles[index]!, seconds)];
  });
  return { depths: Object.fromEntries(settled) as FingerDepths, lift: lift + (wanted - lift) * easedIn(wanted > lift ? lifts.pushedOut : lifts.sinksBack, seconds) };
}

function shareNext(share: SecondOrder, wanted: boolean, motion: Motion, seconds: number): SecondOrder {
  const { goesPast } = TOUCHING;
  const next = stepSecondOrder(share, motion, [wanted ? 1 + goesPast : -goesPast, 0, 0], seconds);
  if (wanted && next.value[0] >= 1) return settleAt([1, 0, 0]);
  return next.value[0] <= 0 && !wanted ? settleAt([0, 0, 0]) : next;
}

export function bestWish(wishes: readonly TouchWish[], limb: LimbEnd): TouchWish | undefined {
  return ORDER.flatMap((purpose) => wishes.filter((wish) => wish.limb === limb && wish.purpose === purpose))[0];
}

const holdOf = (hand: TouchingHand | null, freedom: number): ArmHold | null => hand && { turns: hand.arm.turns, share: shareOf(hand) * freedom, shape: restingHand(hand.depths), opens: 0, from: hand.free };

export function createTouching(sources: readonly TouchSource[]): Touching {
  let hands: Hands = EMPTY;

  const held = (limb: LimbEnd): HeldTouch | null => {
    const hand = hands[sideOf(limb)];
    return hand && { at: hand.place.at, normal: hand.place.normal, purpose: hand.purpose, press: hand.press, share: shareOf(hand), miss: hand.miss };
  };

  const taken = (body: Reached, side: Side, wish: TouchWish): TouchingHand => {
    const lying: Lying = { at: wish.at, normal: wish.normal, fingers: wish.fingers ?? sub(body.pose.neck, body.pose.pelvis) };
    return { purpose: wish.purpose, press: wish.press, lying, place: lying, step: null, share: settleAt([0, 0, 0]), arm: armAtRest(turnsOf(body, side)), free: turnsOf(body, side), depths: RESTING, lift: 0, miss: Infinity };
  };

  const laid = (body: Reached, side: Side, hand: TouchingHand, wish: TouchWish, isSolid: Solid, feel: Feel, seconds: number): TouchingHand => {
    const { over: palmOver, reaches, quickest, quickening } = PURPOSES[wish.purpose];
    const over = palmOver + hand.lift;
    const wished: Lying = { at: wish.at, normal: wish.normal, fingers: wish.fingers ?? hand.place.fingers };
    const { place, step } = placedNext(hand, wish.purpose, wished, feel, seconds);
    const lying = step ? arcedOver(step, place) : place;
    const shoulder = body.pose[`shoulder${side}`];
    const lie = withinReach(lieOf(lying, over), shoulder);
    const search = { chest: frameOf(body.pose, 'chest'), shoulder, side, easy: TOUCHING.easy, from: hand.arm.turns, ...TOUCHING.cares, lie };
    const arm = swungToward(hand.arm, keptBent(laidArm(search)), seconds, { quickest, quickening });
    const placed = armOf(body.pose, side, arm.turns);
    return {
      purpose: wish.purpose,
      press: wish.press,
      lying,
      place,
      step,
      share: shareNext(hand.share, true, reaches, seconds),
      arm,
      free: hand.free,
      ...fingersLaid(isSolid, placed, side, hand, seconds),
      miss: distanceBetween(placed.wrist, lieOf(place, over).wrist),
    };
  };

  const lettingGo = (hand: TouchingHand, motion: Motion, seconds: number): TouchingHand | null => {
    const share = shareNext(hand.share, false, motion, seconds);
    return share.value[0] <= 0 ? null : { ...hand, press: 0, step: null, share };
  };

  return {
    hold: (body, walker, { ground, isAble }, seconds) => {
      const isSolid = solidIn(ground);
      const feel = createFeel(isSolid);
      const isFree = (limb: LimbEnd): boolean => body.hands[sideOf(limb)].held < TOUCHING.freeBelow;
      const wishes = isAble ? sources.flatMap((source) => source.wishes({ pose: body.pose, walker, seconds, feel, held, isFree })) : [];
      const next = SIDES.map((side) => {
        const before = hands[side];
        const hand = before && { ...before, free: turnedToward(before.free, turnsOf(body, side), seconds, TOUCHING.freeArmTurns) };
        const wish = isFree(limbOf(side)) ? bestWish(wishes, limbOf(side)) : undefined;
        if (wish) return [side, laid(body, side, hand ?? taken(body, side, wish), wish, isSolid, feel, seconds)] as const;
        return [side, hand && lettingGo(hand, isAble ? TOUCHING.letsGo : TOUCHING.breaksOff, seconds)] as const;
      });
      hands = Object.fromEntries(next) as unknown as Hands;
      if (hands.L === null && hands.R === null) return body;
      const freedom = (side: Side): number => 1 - smoothstep(0, TOUCHING.othersHold, body.hands[side].held);
      return withArmsHolding(body, { L: holdOf(hands.L, freedom('L')), R: holdOf(hands.R, freedom('R')) });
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
