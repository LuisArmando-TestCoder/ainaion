/** @central How the being loses its balance and wins it back. No action is named here. Whoever asks the body for a way to go is compared with what it was already doing (`surprise`), and the body with the upright one that could go there (`unreadyIn`). A body that stands ready simply goes. One that kneels, crouches or reaches cannot bring its legs along at once, so only its weight sets out, as a pendulum that topples over the feet. While that weight can still be stopped by the feet that bear it, the trunk merely sways. Past that a foot is thrown to where the weight will be, step after step, until the weight stays between the feet, or until it is out of reach of any step and the hands must take it. `share` says how much of the body the stumble has, and `loosened` how far the muscles give way to it. */
import { massCentre } from '../body/mass-centre.ts';
import { JOINTS, LIMB, SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { rotateSubtree, bentWithinRange } from '../body/joint-limits.ts';
import { carriedOver, difference, type Difference } from '../anim/carried-over.ts';
import { createSemiRigid, type SemiRigid } from './semi-rigid.ts';
import { staggered, sunkToReach, withinStride, type StaggerMotion } from '../anim/staggering.ts';
import { targetPose } from '../anim/gait.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import type { Restore } from '../math/restore.ts';
import type { Loosened } from '../math/loosened.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { bodyToWorld } from './posture.ts';
import type { Passage } from '../world/portal.ts';
import { cameDown, isDown, isRollingOver } from './landing.ts';
import { aloft, gravityOf, STEP_UP, swimming, upOf, WALK_SPEED, type Ground, type WalkerIntent, type WalkerState } from './walker.ts';

export const STUMBLING = {
  unready: { from: 0.26, full: 0.42 },
  expectsWithin: 0.3,
  startlesFrom: 0.3,
  turnAsksFor: 0.9,
  gripShare: 0.65,
  bears: { heel: 0.05, toe: 0.1, aside: 0.05 },
  sways: { perMetre: 2.2, most: 0.5, loosens: 0.35, still: 1e-3 },
  trips: 0.05,
  step: { seconds: 0.24, over: 0.06, lift: 0.1, apart: 0.1, crossingCosts: 4, againCosts: 0.3, most: 5 },
  outOfReach: 0.8,
  steadies: 0.6,
  settled: { speed: 0.3, within: 0.1 },
  runsOnAfter: 2,
  turnsBy: 0.35,
  goesDown: { drops: 3, rollsFrom: 2.4 },
  posture: { frequency: 2.6, damping: 0.85, response: 0 },
  takesOver: 0.05,
  letsGo: 0.22,
  firmBelow: 0.01,
  handsOverWithin: 0.22,
} as const satisfies Record<string, number | Motion | object>;

export type StumblingMeasures = Loosened<typeof STUMBLING>;

interface Step {
  readonly side: Side;
  readonly from: Vec3;
  readonly to: Vec3;
  readonly progress: number;
}

interface Sway {
  readonly offset: Vec3;
  readonly velocity: Vec3;
}

interface Stagger {
  readonly velocity: Vec3;
  readonly feet: Readonly<Record<Side, Vec3>>;
  readonly step: Step | null;
  readonly last: Side | null;
  readonly steps: number;
  readonly calmFor: number;
  readonly tips: SecondOrder;
  readonly centre: SecondOrder;
}

interface Handover {
  readonly from: BodyPose;
  readonly difference: Difference | null;
  readonly spent: number;
}

type Ask = readonly [aside: number, ahead: number];

export interface Stumbling {
  readonly steers: (intent: WalkerIntent, walker: WalkerState, shown: BodyPose, ground: Ground, seconds: number) => WalkerIntent;
  readonly carried: (walker: WalkerState, shown: BodyPose, ground: Ground, seconds: number) => WalkerState;
  readonly hold: (pose: BodyPose, walker: WalkerState, seconds: number) => BodyPose;
  readonly share: () => number;
  readonly isStaggering: () => boolean;
  readonly letGo: () => void;
  readonly carry: (passage: Passage) => void;
  readonly keep: () => Restore;
}

const ZERO: Vec3 = [0, 0, 0];
const STILL_SWAY: Sway = { offset: ZERO, velocity: ZERO };
const NOTHING_ASKED: Ask = [0, 0];
const UPRIGHT_WEIGHT = massCentre(targetPose(0, 0))[1];
const other = (side: Side): Side => (side === 'L' ? 'R' : 'L');
const rightBeside = (walker: WalkerState): Vec3 => normalize(cross(upOf(walker), walker.forward));
const reachedIn = (seconds: number, within: number): number => 1 - Math.exp(-seconds / within);

function localTo(walker: WalkerState): (point: Vec3) => Vec3 {
  const axes = [rightBeside(walker), upOf(walker), walker.forward] as const;
  return (point) => {
    const apart = sub(point, walker.position);
    return [dot(apart, axes[0]), dot(apart, axes[1]), dot(apart, axes[2])];
  };
}

const placedBy = (place: (point: Vec3) => Vec3, pose: BodyPose): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, place(pose[joint])])) as BodyPose;

export function strayFromUpright(shown: BodyPose, walker: WalkerState): number {
  const upright = targetPose(walker.phase, walker.speed);
  const local = localTo(walker);
  return JOINTS.reduce((sum, joint) => sum + distanceBetween(local(shown[joint]), upright[joint]), 0) / JOINTS.length;
}

export function unreadyIn(shown: BodyPose, walker: WalkerState, { unready }: Pick<StumblingMeasures, 'unready'> = STUMBLING): number {
  if (aloft(walker) || swimming(walker) || walker.wading > 0 || walker.slide > 0) return 0;
  return smoothstep(unready.from, unready.full, strayFromUpright(shown, walker));
}

function boundedBy(vector: Vec3, most: number): Vec3 {
  const far = length(vector);
  return far <= most ? vector : scale(vector, most / far);
}

const clamped = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const swingsAt = (gravity: number): number => Math.sqrt(gravity / UPRIGHT_WEIGHT);
const topplesTo = ({ offset, velocity }: Sway, rate: number): Vec3 => add(offset, scale(velocity, 1 / rate));

function toppled({ offset, velocity }: Sway, pivot: Vec3, push: Vec3, rate: number, seconds: number): Sway {
  const next = add(velocity, scale(add(scale(sub(offset, pivot), rate * rate), push), seconds));
  return { offset: add(offset, scale(next, seconds)), velocity: next };
}

function onto(ground: Ground, point: Vec3, above = 0): Vec3 {
  const up = normalize(point);
  return scale(up, ground.under(up).radius + above);
}

function nearestBetween(from: Vec3, to: Vec3, point: Vec3): Vec3 {
  const along = sub(to, from);
  return add(from, scale(along, clamped(dot(sub(point, from), along) / Math.max(1e-9, dot(along, along)), 0, 1)));
}

export function createStumbling(measures: StumblingMeasures = STUMBLING, limbs: SemiRigid = createSemiRigid()): Stumbling {
  const { bears, sways, trips, settled, posture } = measures;
  let expected: Ask = NOTHING_ASKED;
  let asked: Ask = NOTHING_ASKED;
  let push: Vec3 = ZERO;
  let sway = STILL_SWAY;
  let stagger: Stagger | null = null;
  let asksFor: Vec3 = ZERO;
  let share = 0;
  let handover: Handover | null = null;
  let shownFrom: WalkerState | null = null;

  const underSoles = (walker: WalkerState, bearing: Vec3, wanted: Vec3): Vec3 => {
    const right = rightBeside(walker);
    const apart = sub(wanted, bearing);
    return add(bearing, add(scale(walker.forward, clamped(dot(apart, walker.forward), -bears.heel, bears.toe)), scale(right, clamped(dot(apart, right), -bears.aside, bears.aside))));
  };

  const swayedOn = (walker: WalkerState, rate: number, seconds: number): boolean => {
    if (push === ZERO && sway === STILL_SWAY) return false;
    const pivot = underSoles(walker, ZERO, scale(topplesTo(sway, rate), 1 + measures.steadies));
    sway = toppled(sway, pivot, push, rate, seconds);
    const beyond = topplesTo(sway, rate);
    if (length(push) < sways.still && length(sway.offset) + length(sway.velocity) < sways.still) sway = STILL_SWAY;
    return distanceBetween(beyond, underSoles(walker, ZERO, beyond)) > trips;
  };

  const thrownOff = (walker: WalkerState, shown: BodyPose, ground: Ground): Stagger => {
    const local = localTo(shownFrom ?? walker);
    const [aside, high, ahead] = local(massCentre(shown));
    handover = handedOver(walker, shown);
    const velocity = add(sway.velocity, scale(walker.forward, walker.speed));
    return {
      velocity,
      feet: { L: onto(ground, shown.ankleL, LIMB.ankleHeight), R: onto(ground, shown.ankleR, LIMB.ankleHeight) },
      step: null,
      last: null,
      steps: 0,
      calmFor: 0,
      tips: settleAt([dot(velocity, rightBeside(walker)), 0, dot(velocity, walker.forward)]),
      centre: settleAt([aside, high - UPRIGHT_WEIGHT, ahead]),
    };
  };

  const landsAt = (walker: WalkerState, side: Side, bearing: Vec3, velocity: Vec3, rate: number, left: number, ground: Ground): { readonly foot: Vec3; readonly isInReach: boolean } => {
    const up = upOf(walker);
    const flat = (point: Vec3): Vec3 => tangentPart(sub(point, walker.position), up);
    const pivot = underSoles(walker, flat(bearing), topplesTo({ offset: ZERO, velocity }, rate));
    const [grows, falls] = [Math.exp(rate * left), Math.exp(-rate * left)];
    const ahead = scale(sub(scale(velocity, 1 / rate), pivot), grows);
    const behind = scale(add(scale(velocity, 1 / rate), pivot), -falls);
    const [beyond, weight] = [add(pivot, ahead), add(pivot, scale(add(ahead, behind), 0.5))];
    const right = rightBeside(walker);
    const asideOf = (point: Vec3): number => dot(point, right) * sideSign(side);
    const apart = Math.max(0, measures.step.apart - (asideOf(beyond) - asideOf(weight)));
    const over = scale(normalize(add(velocity, scale(walker.forward, 1e-6))), measures.step.over);
    const foot = add(add(beyond, over), scale(right, sideSign(side) * apart));
    return { foot: onto(ground, add(walker.position, foot), LIMB.ankleHeight), isInReach: distanceBetween(beyond, weight) < measures.outOfReach };
  };

  const nextStep = ({ feet, last, velocity }: Stagger, walker: WalkerState, rate: number, ground: Ground): { readonly side: Side; readonly foot: Vec3; readonly isInReach: boolean } => {
    const { step: { seconds: takes, apart, crossingCosts, againCosts } } = measures;
    const right = rightBeside(walker);
    const ways = SIDES.map((side) => {
      const standing = feet[other(side)];
      const place = landsAt(walker, side, standing, velocity, rate, takes, ground);
      const crosses = Math.max(0, apart - dot(sub(place.foot, standing), right) * sideSign(side));
      return { side, ...place, costs: distanceBetween(feet[side], place.foot) + crossingCosts * crosses + (side === last ? againCosts : 0) };
    });
    return ways.reduce((best, way) => (way.costs < best.costs ? way : best));
  };

  const steppedOn = (now: Stagger, walker: WalkerState, ground: Ground, rate: number, seconds: number): Stagger | 'down' => {
    const { step: { seconds: takes, most } } = measures;
    const beyond = add(walker.position, scale(now.velocity, 1 / rate));
    if (now.step) {
      const { side, from, progress } = now.step;
      const done = progress + seconds / takes;
      const { foot } = landsAt(walker, side, now.feet[other(side)], now.velocity, rate, Math.max(0, 1 - done) * takes, ground);
      if (done < 1) return { ...now, step: { side, from, to: foot, progress: done } };
      return { ...now, feet: { ...now.feet, [side]: foot }, step: null, last: side, steps: now.steps + 1 };
    }
    const between = nearestBetween(now.feet.L, now.feet.R, beyond);
    const flat = (point: Vec3): Vec3 => tangentPart(sub(point, walker.position), upOf(walker));
    if (distanceBetween(flat(beyond), underSoles(walker, flat(between), flat(beyond))) <= trips) return now;
    const { side, foot, isInReach } = nextStep(now, walker, rate, ground);
    if (!isInReach || now.steps >= most) return 'down';
    return { ...now, step: { side, from: now.feet[side], to: foot, progress: 0 }, calmFor: 0 };
  };

  const pivotOf = (now: Stagger, walker: WalkerState, rate: number): Vec3 => {
    const flat = (point: Vec3): Vec3 => tangentPart(sub(point, walker.position), upOf(walker));
    const beyond = scale(now.velocity, 1 / rate);
    if (now.step) return underSoles(walker, flat(now.feet[other(now.step.side)]), beyond);
    const [left, right] = [flat(now.feet.L), flat(now.feet.R)];
    const wanted = add(beyond, scale(sub(beyond, mix(left, right, 0.5)), measures.steadies));
    return underSoles(walker, nearestBetween(left, right, wanted), wanted);
  };

  const postured = (now: Stagger, walker: WalkerState, seconds: number): Stagger => {
    const { ankles } = motionOf(now, walker);
    const tips: Vec3 = [dot(now.velocity, rightBeside(walker)), 0, dot(now.velocity, walker.forward)];
    const toWorld = bodyToWorld(walker);
    const dragged = (side: Side): Vec3 => (now.step?.side === side ? now.feet[side] : toWorld(ankles[side]));
    return { ...now, feet: { L: dragged('L'), R: dragged('R') }, tips: stepSecondOrder(now.tips, posture, tips, seconds), centre: stepSecondOrder(now.centre, posture, [0, -sunkToReach(ankles), 0], seconds) };
  };

  const motionOf = ({ feet, step, tips, centre }: Stagger, walker: WalkerState): StaggerMotion => {
    const local = localTo(walker);
    const lifted = { L: 0, R: 0 };
    const ankles = { L: local(feet.L), R: local(feet.R) };
    if (step) {
      const share = smoothstep(0, 1, step.progress);
      lifted[step.side] = Math.sin(Math.PI * step.progress);
      ankles[step.side] = add(local(mix(step.from, step.to, share)), [0, measures.step.lift * lifted[step.side], 0]);
    }
    return { ankles: { L: withinStride(ankles.L, 'L'), R: withinStride(ankles.R, 'R') }, lifted, tips: tips.value, centre: centre.value };
  };

  const swayedBy = (pose: BodyPose, walker: WalkerState): BodyPose => {
    const far = length(sway.offset);
    if (far === 0) return pose;
    const bowed = { ...pose };
    rotateSubtree(bowed, 'chest', bowed.belly, normalize(cross(upOf(walker), sway.offset)), Math.min(sways.most, sways.perMetre * far));
    return bentWithinRange(bowed);
  };

  const loosened = (): number => {
    const loose = Math.max(share, sways.loosens * Math.min(1, length(sway.offset) / trips));
    return loose < measures.firmBelow ? 0 : loose;
  };

  const letGo = (): void => {
    [stagger, sway, push, handover] = [null, STILL_SWAY, ZERO, null];
  };

  const handedOver = (walker: WalkerState, shown: BodyPose): Handover => ({ from: placedBy(localTo(shownFrom ?? walker), shown), difference: null, spent: 0 });

  const handsBack = (walker: WalkerState, shown: BodyPose): void => {
    letGo();
    expected = asked;
    handover = handedOver(walker, shown);
  };

  const movedOn = (walker: WalkerState, velocity: Vec3, ground: Ground, seconds: number): { readonly walker: WalkerState; readonly isStopped: boolean; readonly isOverAnEdge: boolean } => {
    const position = onto(ground, add(walker.position, scale(velocity, seconds)));
    const rises = length(position) - length(walker.position);
    if (rises > STEP_UP) return { walker, isStopped: true, isOverAnEdge: false };
    const placed = rises < -STEP_UP ? scale(normalize(position), length(walker.position)) : position;
    return { walker: { ...walker, position: placed, forward: normalize(tangentPart(walker.forward, normalize(placed))) }, isStopped: false, isOverAnEdge: rises < -STEP_UP };
  };

  const goesAhead = (walker: WalkerState, velocity: Vec3): WalkerState => ({ ...walker, speed: dot(velocity, walker.forward) });

  const wentDown = (walker: WalkerState, { velocity, centre, last }: Stagger): WalkerState => {
    const ahead = dot(velocity, walker.forward);
    const { drops, rollsFrom } = measures.goesDown;
    const kind = ahead > rollsFrom ? 'roll' : ahead > Math.abs(dot(velocity, rightBeside(walker))) ? 'tap' : 'spider';
    return { ...goesAhead(walker, velocity), landing: cameDown(kind, { from: centre.value[1], into: drops, lead: last ?? 'R' }), lastLanding: kind };
  };

  const isOver = (now: Stagger): boolean => {
    if (now.step) return false;
    const runsOn = now.steps >= measures.runsOnAfter && dot(now.velocity, asksFor) > settled.speed * length(asksFor) && length(asksFor) > 0;
    return runsOn || now.calmFor > settled.within;
  };

  return {
    share: () => share,
    isStaggering: () => stagger !== null,
    letGo,
    steers: (intent, walker, shown, ground, seconds) => {
      shownFrom = walker;
      const ask: Ask = [intent.turn * measures.turnAsksFor, intent.forward * WALK_SPEED];
      asked = ask;
      const isAsked = ask[0] !== 0 || ask[1] !== 0;
      const isRolling = isDown(walker.landing) && isRollingOver(walker.landing);
      const unready = stagger ? 1 : unreadyIn(shown, walker, measures);
      const inWorld = ([aside, ahead]: Ask): Vec3 => add(scale(rightBeside(walker), -aside), scale(walker.forward, ahead));
      const unexpected: Ask = [ask[0] - expected[0], ask[1] - expected[1]];
      const surprise = isAsked && !isRolling && Math.hypot(...unexpected) > measures.startlesFrom ? unexpected : NOTHING_ASKED;
      const most = measures.gripShare * gravityOf(ground, walker.position);
      push = unready > 0 && surprise !== NOTHING_ASKED ? boundedBy(scale(inWorld(surprise), unready / measures.expectsWithin), most) : ZERO;
      asksFor = isAsked ? inWorld(ask) : ZERO;
      expected = expected.map((was, axis) => was + (ask[axis]! - was) * reachedIn(seconds, measures.expectsWithin)) as unknown as Ask;
      if (stagger) return { ...intent, forward: 0, turn: intent.turn * measures.turnsBy, jump: false, slide: false };
      return unready > 0 ? { ...intent, turn: intent.turn * (1 - unready) } : intent;
    },
    carried: (walker, shown, ground, seconds) => {
      const [wanted, within] = stagger ? [1, measures.takesOver] : [0, measures.letsGo];
      share = wanted + (share - wanted) * Math.exp(-seconds / within);
      handover = handover && handover.spent < measures.handsOverWithin ? { ...handover, spent: handover.spent + seconds } : null;
      if (aloft(walker) || swimming(walker)) {
        letGo();
        return walker;
      }
      const rate = swingsAt(gravityOf(ground, walker.position));
      if (!stagger) {
        if (!swayedOn(walker, rate, seconds)) return walker;
        stagger = thrownOff(walker, shown, ground);
        sway = STILL_SWAY;
      }
      const now: Stagger = stagger;
      const { velocity } = toppled({ offset: ZERO, velocity: tangentPart(now.velocity, upOf(walker)) }, pivotOf(now, walker, rate), push, rate, seconds);
      const { walker: moved, isStopped, isOverAnEdge } = movedOn({ ...walker, speed: 0, landing: null }, velocity, ground, seconds);
      if (isOverAnEdge) {
        letGo();
        return goesAhead(moved, velocity);
      }
      const going: Stagger = { ...now, velocity: isStopped ? ZERO : velocity };
      const next = steppedOn(going, moved, ground, rate, seconds);
      if (next === 'down') {
        handsBack(walker, shown);
        return wentDown(moved, going);
      }
      stagger = postured({ ...next, calmFor: !next.step && length(next.velocity) < settled.speed ? next.calmFor + seconds : 0 }, moved, seconds);
      if (!isOver(stagger)) return moved;
      const { last } = stagger;
      handsBack(walker, shown);
      return { ...goesAhead(moved, velocity), phase: last === 'R' ? 0.5 : 0 };
    },
    hold: (pose, walker, seconds) => {
      const toWorld = bodyToWorld(walker);
      const wanted = stagger ? placedBy(toWorld, staggered(motionOf(stagger, walker))) : swayedBy(pose, walker);
      if (handover && !handover.difference) handover = { ...handover, difference: difference(placedBy(toWorld, handover.from), wanted) };
      const next = handover?.difference ? bentWithinRange(carriedOver(wanted, handover.difference, 1 - smoothstep(0, measures.handsOverWithin, handover.spent))) : wanted;
      return limbs.swung(next, loosened(), seconds);
    },
    carry: (passage) => {
      const { point, direction } = passage;
      limbs.carry(passage);
      [push, asksFor, sway] = [direction(push), direction(asksFor), sway === STILL_SWAY ? sway : { offset: direction(sway.offset), velocity: direction(sway.velocity) }];
      handover = handover?.difference ? { ...handover, difference: { ...handover.difference, pelvis: direction(handover.difference.pelvis) } } : handover;
      stagger = stagger && { ...stagger, velocity: direction(stagger.velocity), feet: { L: point(stagger.feet.L), R: point(stagger.feet.R) }, step: stagger.step && { ...stagger.step, from: point(stagger.step.from), to: point(stagger.step.to) } };
    },
    keep: () => {
      const restoreLimbs = limbs.keep();
      const kept = { expected, push, sway, stagger, asksFor, share, handover };
      return () => {
        restoreLimbs();
        ({ expected, push, sway, stagger, asksFor, share, handover } = kept);
      };
    },
  };
}
