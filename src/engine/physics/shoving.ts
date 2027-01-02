/** @central A person who pushes a boat, hands on top of its edge. The edge is a line on the hull (`world/rowboat-rim.ts`), and each hand keeps its own place on that line, to the left and the right of where he stands, so the two follow every curve of it: along a side, round the corner of the transom, or one on each side of the stem. The hands lie where they were put for as long as the hull is pushed straight and step on only when he has gone round it. He bows and sinks as far as his arms need to come down to it and no further, and a little more while he presses, on a spring. What the push does to the hull is said in boating.ts and rowboat.ts; this is only his body. The hands themselves are moved by touching.ts, which is told how far the hull has gone since the last step. */
import { AT_EASE, dodgedPose, isAtEase, POSTURE_RANGE, type Posture, standingFrame, withinRange } from '../anim/dodging.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { REST_POSE, SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { distanceBetween, dot, scale, sub, type Vec3 } from '../math/vec3.ts';
import { rimAt, rimBetween } from '../world/rowboat-rim.ts';
import { type Placed, placedPoint } from './rowboat.ts';
import type { Feeling, TouchSource, TouchWish } from './touching.ts';
import type { WalkerState } from './walker.ts';

export const SHOVING = {
  apart: 0.19,
  stepsAfter: 0.15,
  reach: { takes: 0.56, keeps: 0.62 },
  bows: { arm: 0.5, steps: 12, trunk: 0.38, hipsGoBack: 0.16, sinks: 0.3, pressing: 0.1 },
  moves: { frequency: 1.2, damping: 1, response: 0 },
  press: 0.6,
  upAt: 0.01,
} as const satisfies Record<string, number | Motion | object>;

export interface RimWithin {
  readonly hull: Placed;
  readonly place: number;
  readonly pushes: number;
}

export interface Shoving extends TouchSource {
  readonly reach: (rim: RimWithin | null) => void;
  readonly isReaching: () => boolean;
  readonly isComingUp: () => boolean;
  readonly hold: (pose: BodyPose, walker: WalkerState, seconds: number) => BodyPose;
  readonly letGo: () => void;
}

interface Plant {
  readonly place: number;
  readonly at: Vec3;
}

type Plants = Readonly<Record<Side, Plant | null>>;

const NOWHERE: Plants = { L: null, R: null };
const STILL = settleAt([0, 0, 0]);
const SHOULDER_HEIGHT = REST_POSE.shoulderR[1];

const bowedBy = (share: number): Posture => withinRange({ ...AT_EASE, sink: SHOVING.bows.sinks * share ** 1.5, bow: POSTURE_RANGE.bow[1] * share });

export function bowToRim(high: number, ahead: number): number {
  const { arm, steps, trunk, hipsGoBack } = SHOVING.bows;
  const shortAt = (share: number): number => {
    const { sink, bow } = bowedBy(share);
    return Math.hypot(SHOULDER_HEIGHT - sink - trunk * (1 - Math.cos(bow)) - high, ahead - (trunk - hipsGoBack) * Math.sin(bow)) - arm;
  };
  let [share, short] = [0, shortAt(0)];
  for (let step = 1; step <= steps && short > 0; step++) {
    const before = short;
    short = shortAt(step / steps);
    if (short >= before) break;
    share = (step - 1 + Math.min(1, before / (before - short))) / steps;
  }
  return share;
}

export function createShoving(): Shoving {
  let rim: RimWithin | null = null;
  let plants = NOWHERE;
  let bow: SecondOrder = STILL;

  const wishFor = (side: Side, { hull, place }: RimWithin, { pose, walker, isFree, wristFor }: Feeling): TouchWish | null => {
    const { right } = standingFrame(walker.position, walker.forward);
    const towardRight = dot(rotateByQuaternion(hull.turn, rimAt(place).along), right) < 0 ? -1 : 1;
    const wanted = place + towardRight * sideSign(side) * SHOVING.apart;
    const before = plants[side];
    const stays = before !== null && Math.abs(rimBetween(before.place, wanted)) < SHOVING.stepsAfter;
    const on = stays ? before.place : wanted;
    const { at: local, outward } = rimAt(on);
    const [at, normal, facing] = [placedPoint(hull, local), rotateByQuaternion(hull.turn, [0, 1, 0]), rotateByQuaternion(hull.turn, outward)];
    const fingers = scale(facing, -1);
    const isWithin = distanceBetween(pose[`shoulder${side}`], wristFor({ at, normal, fingers }, 'grip')) < (before ? SHOVING.reach.keeps : SHOVING.reach.takes);
    if (!isFree(`hand${side}`) || !isWithin) {
      plants = { ...plants, [side]: null };
      return null;
    }
    plants = { ...plants, [side]: { place: on, at } };
    const moved = before ? sub(placedPoint(hull, rimAt(before.place).at), before.at) : undefined;
    return { limb: `hand${side}`, at, normal, fingers, face: { at, normal: facing }, purpose: 'grip', press: SHOVING.press, ...(moved && { moved }) };
  };

  return {
    reach: (next) => {
      rim = next;
      if (!next) plants = NOWHERE;
    },
    isReaching: () => rim !== null,
    isComingUp: () => bow.value[0] > SHOVING.upAt,
    hold: (pose, walker, seconds) => {
      const { up, forward } = standingFrame(walker.position, walker.forward);
      const away = rim && sub(placedPoint(rim.hull, rimAt(rim.place).at), walker.position);
      const wanted = away ? Math.min(1, bowToRim(dot(away, up), dot(away, forward)) + SHOVING.bows.pressing * rim!.pushes) : 0;
      bow = stepSecondOrder(bow, SHOVING.moves, [wanted, 0, 0], seconds);
      const posture = bowedBy(Math.max(0, bow.value[0]));
      return isAtEase(posture) ? pose : dodgedPose(pose, standingFrame(walker.position, walker.forward), posture);
    },
    wishes: (feeling) => {
      const held = rim;
      return held ? SIDES.flatMap((side) => wishFor(side, held, feeling) ?? []) : [];
    },
    letGo: () => {
      [rim, plants, bow] = [null, NOWHERE, STILL];
    },
    carry: () => {
      [rim, plants] = [null, NOWHERE];
    },
    keep: () => {
      const kept = { rim, plants, bow };
      return () => {
        ({ rim, plants, bow } = kept);
      };
    },
  };
}
