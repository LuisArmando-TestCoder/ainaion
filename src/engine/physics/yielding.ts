/** @central The trunk gives way where walls are close. Beside one wall he shifts and bends a little away from it; between two that leave no room for his shoulders he turns them until they fit, the same shoulder ahead all the way through; and when a wall stops him and his hands are on it, the weight that still moves leans him from the waist toward it over his hands and is pushed back out, while his hips and feet stay as they stand. It is the same posture a dodge uses, laid on the same pose while the feet stay where they walk, and it moves on springs. The walls are felt from the line he walks on and not from the body that bends, so the answer never chases itself. `keptClear` is what the camera leans on: it looks at the line he walks on, and closer to a wall than CLEAR_WAY.radius its lens starts to bump against the stone, so as he walks that line drifts out to the radius, or to the middle where there is not room for two, no faster than a small part of his own pace and only where the ground beside him is as good to walk on. YIELDING and CLEAR_WAY hold the measures of a grown person; `createYielding` takes any others, and the build of the body. */
import { AT_EASE, dodgedPose, isAtEase, type Posture, standingFrame, withinRange } from '../anim/dodging.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { type Build, FIGURE, SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { enforceLimits, rotateSubtree } from '../body/joint-limits.ts';
import type { Loosened } from '../math/loosened.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { gapToward, solidIn } from './surface.ts';
import type { Ground, WalkerState } from './walker.ts';

export const YIELDING = {
  heights: [1.3, 0.95],
  ahead: 0.18,
  besideShoulders: 0.1,
  slimmest: 0.12,
  shiftsMost: 0.14,
  bendsPerMetre: 1.6,
  bendsMost: 0.22,
  straightens: 0.03,
  folds: { perSpeed: 0.4, fastest: 4, pressing: 0.32, room: [0.28, 0.42], stretching: 0.45, stretch: [0.42, 0.6], shoulderHigh: 1.33 },
  moves: { frequency: 1.1, damping: 1, response: 0 },
} as const satisfies Record<string, number | Motion | object>;

export const CLEAR_WAY = {
  radius: 0.5,
  perPace: 0.3,
  perMetre: 2.5,
  height: 1.3,
  ahead: [0, 0.35],
  steepest: 0.6,
  moves: { frequency: 1.2, damping: 1, response: 0 },
} as const satisfies Record<string, number | Motion | readonly number[]>;

export type YieldingMeasures = Loosened<typeof YIELDING>;
export type ClearWayMeasures = Loosened<typeof CLEAR_WAY>;

export interface Yielding {
  readonly keptClear: (walker: WalkerState, around: { readonly ground: Ground; readonly isAble: boolean }, seconds: number) => WalkerState;
  readonly hold: (pose: BodyPose, walker: WalkerState, around: { readonly ground: Ground; readonly isAble: boolean; readonly propped: readonly Vec3[] }, seconds: number) => BodyPose;
  readonly posture: () => Posture;
  readonly letGo: () => void;
  readonly keep: () => Restore;
}

const STILL = settleAt([0, 0, 0]);

type Gaps = Readonly<Record<Side, number>>;
type Spot = readonly [height: number, ahead: number];

function gapsBeside(walker: WalkerState, ground: Ground, spots: readonly Spot[], reach: number): Gaps {
  const { up, right, forward } = standingFrame(walker.position, walker.forward);
  const isSolid = solidIn(ground);
  const gapOn = (side: Side): number => Math.min(...spots.map(([height, ahead]) => {
    const from = add(walker.position, add(scale(up, height), scale(forward, ahead)));
    return gapToward(isSolid, from, scale(right, sideSign(side)), reach) ?? reach;
  }));
  return { L: gapOn('L'), R: gapOn('R') };
}

const roomFor = ({ besideShoulders }: YieldingMeasures, { limb }: Build): number => limb.shoulderHalfWidth + besideShoulders;

export function asideFor({ L, R }: Gaps, { radius }: ClearWayMeasures = CLEAR_WAY): number {
  return L + R < 2 * radius ? (R - L) / 2 : Math.max(0, radius - L) - Math.max(0, radius - R);
}

function movedAside(walker: WalkerState, metres: number, ground: Ground, steepest: number): WalkerState {
  const { up, right, forward } = standingFrame(walker.position, walker.forward);
  const beside = normalize(add(walker.position, scale(right, metres)));
  const { radius } = ground.under(beside);
  const rises = Math.abs(radius - ground.under(up).radius);
  if (rises > steepest * Math.abs(metres)) return walker;
  return { ...walker, position: scale(beside, radius), forward: normalize(tangentPart(forward, beside)) };
}

export function yieldedTo(gaps: Gaps, leads: Side, measures: YieldingMeasures = YIELDING, build: Build = FIGURE): Posture {
  const room = roomFor(measures, build);
  const { slimmest, shiftsMost, bendsPerMetre, bendsMost } = measures;
  const short = { L: Math.max(0, room - gaps.L), R: Math.max(0, room - gaps.R) };
  const half = (gaps.L + gaps.R) / 2;
  const twist = half < room ? Math.acos(Math.max(slimmest, half) / room) * sideSign(leads) : 0;
  const aside = half < room ? (gaps.R - gaps.L) / 2 : short.L - short.R;
  const shift = Math.max(-shiftsMost, Math.min(shiftsMost, aside));
  const bend = half < room ? 0 : Math.max(-bendsMost, Math.min(bendsMost, bendsPerMetre * aside));
  return withinRange({ ...AT_EASE, twist, shift, bend });
}

function leaningOn(propped: readonly Vec3[], walker: WalkerState, [least, most]: YieldingMeasures['folds']['room']): number {
  const rooms = propped.map((at) => smoothstep(least, most, dot(sub(at, walker.position), walker.forward)));
  return rooms.length === 0 ? 0 : Math.min(...rooms);
}

function stretchingTo(propped: readonly Vec3[], { position, forward }: WalkerState, { stretch: [least, most], shoulderHigh }: YieldingMeasures['folds']): number {
  const away = propped.map((at) => Math.hypot(dot(sub(at, position), forward), dot(sub(at, position), normalize(position)) - shoulderHigh));
  return smoothstep(least, most, Math.max(0, ...away));
}

export function createYielding(measures: YieldingMeasures = YIELDING, clearWay: ClearWayMeasures = CLEAR_WAY, build: Build = FIGURE): Yielding {
  const trunkSpots = measures.heights.map((height): Spot => [height, measures.ahead]);
  const waySpots = clearWay.ahead.map((ahead): Spot => [clearWay.height, ahead]);
  const seesWalls = 2 * roomFor(measures, build);
  let trunk: SecondOrder = STILL;
  let hips: SecondOrder = STILL;
  let leads: Side = 'L';
  let speed = 0;
  let drift: SecondOrder = STILL;
  const posture = (): Posture => ({ bow: 0, bend: trunk.value[1], twist: trunk.value[2], sink: 0, shift: hips.value[0] });
  return {
    posture,
    keptClear: (walker, { ground, isAble }, seconds) => {
      const { radius, perPace, perMetre, moves } = clearWay;
      const most = isAble && walker.grounded && !walker.blocked ? perPace * Math.abs(walker.speed) : 0;
      const aside = most > 0 ? asideFor(gapsBeside(walker, ground, waySpots, 2 * radius), clearWay) : 0;
      drift = stepSecondOrder(drift, moves, [Math.max(-most, Math.min(most, perMetre * aside)), 0, 0], seconds);
      const pace = Math.max(-most, Math.min(most, drift.value[0]));
      return Math.abs(pace) < 1e-4 ? walker : movedAside(walker, pace * seconds, ground, clearWay.steepest);
    },
    hold: (pose, walker, { ground, isAble, propped }, seconds) => {
      const { folds, moves, straightens } = measures;
      const gaps = isAble ? gapsBeside(walker, ground, trunkSpots, seesWalls) : { L: Infinity, R: Infinity };
      if (Math.abs(trunk.value[2]) < straightens) leads = SIDES.reduce((nearest, side) => (gaps[side] < gaps[nearest] ? side : nearest));
      const wanted = isAble ? yieldedTo(gaps, leads, measures, build) : AT_EASE;
      const leans = isAble && walker.blocked ? leaningOn(propped, walker, folds.room) : 0;
      const isStopped = leans > 0 && speed > 0;
      const pressing = leans * (folds.pressing + folds.stretching * stretchingTo(propped, walker, folds));
      if (isStopped) trunk = { ...trunk, velocity: add(trunk.velocity, [((leans * propped.length) / SIDES.length) * folds.perSpeed * Math.min(folds.fastest, speed), 0, 0]) };
      speed = walker.speed;
      trunk = stepSecondOrder(trunk, moves, [pressing, wanted.bend, wanted.twist], seconds);
      hips = stepSecondOrder(hips, moves, [wanted.shift, 0, 0], seconds);
      const lean = trunk.value[0];
      if (isAtEase(posture()) && Math.abs(lean) < straightens / 10) return pose;
      const frame = standingFrame(walker.position, walker.forward);
      const jointed = { ...dodgedPose(pose, frame, withinRange(posture())) };
      rotateSubtree(jointed, 'chest', jointed.belly, frame.right, lean);
      enforceLimits(jointed);
      return jointed;
    },
    letGo: () => {
      [trunk, hips, drift, speed] = [STILL, STILL, STILL, 0];
    },
    keep: () => {
      const kept = { trunk, hips, drift, leads, speed };
      return () => {
        ({ trunk, hips, drift, leads, speed } = kept);
      };
    },
  };
}
