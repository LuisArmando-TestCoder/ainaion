/** @central A hand that strokes the wall he walks along. When a wall comes within an easy reach beside him the hand on that side goes out to it and glides over it, a little ahead of the shoulder, now somewhat higher and now lower; how it clings and trails is the friction's doing, in touching.ts. It is an idle pleasure: nobody does it at a run, a wall he would have to stretch for is let be, and once he has stood still for a while the hand comes home. What starts it is always narrower than what keeps it, so a hand never hesitates between the two. BRUSHING holds the measures of a grown person; `createBrushing` takes any others, and the build of the body. */
import { standingFrame } from '../anim/dodging.ts';
import { type Build, FIGURE, SIDES, sideSign, type Side } from '../body/anatomy.ts';
import type { Loosened } from '../math/loosened.ts';
import { add, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from '../world/noise.ts';
import type { SurfacePoint } from './surface.ts';
import type { Feeling, TouchWish, TouchSource } from './touching.ts';

export const BRUSHING = {
  high: 1.16,
  lower: [0, 0.18],
  wanders: { metres: 0.09, everyMetres: 1.6 },
  reach: { starts: 0.58, keeps: 0.68 },
  arm: 0.36,
  ahead: { least: 0.1, most: 0.26 },
  pace: { starts: 0.2, keeps: 2.1, startsBelow: 1.7 },
  beside: { starts: 0.55, keeps: 0.75 },
  overhang: 0.75,
  linger: 2.5,
  wavers: 0.12,
  fingers: { ahead: 0.8, up: 0.75 },
  press: 0.05,
} as const;

export type BrushingMeasures = Loosened<typeof BRUSHING>;

interface Brusher {
  readonly measures: BrushingMeasures;
  readonly build: Build;
}

interface Stroke {
  readonly gap: number;
  readonly still: number;
  readonly lost: number;
  readonly wish: TouchWish;
}

type Strokes = Readonly<Record<Side, Stroke | null>>;

const NONE: Strokes = { L: null, R: null };

function aheadFor({ measures: { ahead, arm }, build }: Brusher, gap: number): number {
  const aside = Math.max(0, gap - build.limb.shoulderHalfWidth);
  return Math.max(ahead.least, Math.min(ahead.most, Math.sqrt(Math.max(0, arm ** 2 - aside ** 2))));
}

function heightAt({ high, wanders: { metres, everyMetres } }: BrushingMeasures, place: Vec3): number {
  return high + metres * gradientNoise3(place[0] / everyMetres, place[1] / everyMetres, place[2] / everyMetres, 1);
}

function strokeNext(by: Brusher, { walker, feel, isFree, seconds }: Feeling, side: Side, before: Stroke | null): Stroke | null {
  const { reach, pace, beside, overhang, linger, wavers, fingers, press, lower: lowers } = by.measures;
  const limb = `hand${side}` as const;
  const speed = Math.abs(walker.speed);
  const still = speed < pace.starts ? (before?.still ?? linger) + seconds : 0;
  if (!isFree(limb) || still > linger || speed > (before ? pace.keeps : pace.startsBelow)) return null;
  const { up, right } = standingFrame(walker.position, walker.forward);
  const outward = scale(right, sideSign(side));
  const ahead = scale(walker.forward, aheadFor(by, before?.gap ?? reach.starts));
  const met = lowers.reduce<SurfacePoint | null>((found, lower) => {
    if (found) return found;
    const point = feel(add(walker.position, add(scale(up, heightAt(by.measures, walker.position) - lower), ahead)), outward, before ? reach.keeps : reach.starts);
    const isWall = point !== null && Math.abs(dot(point.normal, walker.forward)) < (before ? beside.keeps : beside.starts) && Math.abs(dot(point.normal, up)) < overhang;
    return isWall ? point : null;
  }, null);
  if (!met) return before && before.lost < wavers ? { ...before, still, lost: before.lost + seconds } : null;
  const wish: TouchWish = { limb, at: met.at, normal: met.normal, press, purpose: 'brush', fingers: normalize(add(scale(walker.forward, fingers.ahead), scale(up, fingers.up))) };
  return { gap: met.gap, still, lost: 0, wish };
}

export function createBrushing(measures: BrushingMeasures = BRUSHING, build: Build = FIGURE): TouchSource {
  let strokes = NONE;
  return {
    wishes: (feeling) => {
      strokes = Object.fromEntries(SIDES.map((side) => [side, strokeNext({ measures, build }, feeling, side, strokes[side])])) as unknown as Strokes;
      return SIDES.flatMap((side) => strokes[side]?.wish ?? []);
    },
    carry: () => {
      strokes = NONE;
    },
    keep: () => {
      const kept = strokes;
      return () => {
        strokes = kept;
      };
    },
  };
}

