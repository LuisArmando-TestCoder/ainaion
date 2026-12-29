/** @central Hands that go out before the body strikes. He sees the wall he is walking into, and as long before he meets it as it takes to raise an arm the hands go to it: both when he meets it squarely, the one on its side when he runs into it at a slant. They stay planted where they first touched for as long as he presses on, and a moment longer. Which hands they are is settled when they go out and not asked again, so he never changes hands against one wall. A place his arm cannot get to once he has come to a stop, or that he has all but passed, is let go of. FENDING holds the measures of a grown person; `createFending` takes any others, and the build of the body. */
import { standingFrame } from '../anim/dodging.ts';
import { type Build, FIGURE, SIDES, sideSign, type Side } from '../body/anatomy.ts';
import type { Loosened } from '../math/loosened.ts';
import { add, distanceBetween, dot, scale, sub, type Vec3 } from '../math/vec3.ts';
import { carriedSurface, type Feeling, type TouchWish, type TouchSource } from './touching.ts';
import type { SurfacePoint } from './surface.ts';
import { WALL_ROOM } from './walker.ts';

export const FENDING = {
  spots: [
    { height: 1.3, aside: 0.19, costs: 0 },
    { height: 1.18, aside: 0.19, costs: 0.04 },
    { height: 1.05, aside: 0.19, costs: 0.08 },
    { height: 1.3, aside: 0.1, costs: 0.05 },
    { height: 1.18, aside: 0.1, costs: 0.09 },
    { height: 1.05, aside: 0.1, costs: 0.13 },
  ],
  sees: { within: 0.42, slowest: 0.3, farthest: 2.2 },
  facing: { least: 0.3, square: 0.82 },
  overhang: 0.7,
  furtherIn: 0.22,
  looksFrom: 0.1,
  stopsAtHeight: 0.5,
  shoulder: { high: 1.33, leansIn: 0.07, reach: 0.6 },
  acrossMost: 0.34,
  tooNear: 0.14,
  staysFor: 0.5,
  fingers: { up: 1, in: 0.18 },
  press: { meeting: 0.3, pushing: 0.8 },
} as const;

export type FendingMeasures = Loosened<typeof FENDING>;

interface Fender {
  readonly measures: FendingMeasures;
  readonly build: Build;
}

interface Fend {
  readonly sides: readonly Side[];
  readonly planted: Readonly<Partial<Record<Side, SurfacePoint>>>;
  readonly idle: number;
}

function yetToWalk({ measures }: Fender, { walker, feel }: Feeling, to: number): number {
  if (walker.blocked) return 0;
  const { up } = standingFrame(walker.position, walker.forward);
  const foot = feel(add(walker.position, scale(up, measures.stopsAtHeight)), walker.forward, measures.sees.farthest);
  return Math.max(0, Math.min(to, foot?.gap ?? to) - WALL_ROOM.ahead);
}

function isInReach(by: Fender, feeling: Feeling, side: Side, { at, normal }: SurfacePoint): boolean {
  const { walker, wristFor } = feeling;
  const { up, right } = standingFrame(walker.position, walker.forward);
  const { shoulder, tooNear, acrossMost } = by.measures;
  const ahead = dot(sub(at, walker.position), walker.forward);
  const stopped = add(walker.position, scale(walker.forward, shoulder.leansIn + yetToWalk(by, feeling, ahead)));
  const from = add(stopped, add(scale(up, shoulder.high), scale(right, sideSign(side) * by.build.limb.shoulderHalfWidth)));
  if (ahead < tooNear || Math.abs(dot(sub(at, from), right)) > acrossMost) return false;
  return distanceBetween(from, wristFor({ at, normal, fingers: up }, 'fend')) < shoulder.reach;
}

function isStillThere({ measures: { looksFrom } }: Fender, { feel }: Feeling, { at, normal }: SurfacePoint): boolean {
  return feel(add(at, scale(normal, looksFrom)), scale(normal, -1), 2 * looksFrom) !== null;
}

function aheadOf(by: Fender, feeling: Feeling, side: Side, reach: number): SurfacePoint | undefined {
  const { walker, feel } = feeling;
  const { up, right } = standingFrame(walker.position, walker.forward);
  const met = by.measures.spots.flatMap(({ height, aside, costs }) => {
    const point = feel(add(walker.position, add(scale(up, height), scale(right, sideSign(side) * aside))), walker.forward, reach);
    const isWall = point !== null && Math.abs(dot(point.normal, up)) < by.measures.overhang && -dot(point.normal, walker.forward) > by.measures.facing.least;
    return isWall && isInReach(by, feeling, side, point) ? [{ point, costs: point.gap + costs }] : [];
  });
  return met.length === 0 ? undefined : met.reduce((best, next) => (next.costs < best.costs ? next : best)).point;
}

function sidesToward(met: Readonly<Record<Side, SurfacePoint | undefined>>, forward: Vec3, right: Vec3, square: number): readonly Side[] {
  const { L, R } = met;
  const surface = L && R ? (L.gap < R.gap ? L : R) : (L ?? R);
  if (!surface) return [];
  if (L && R && -dot(surface.normal, forward) > square) return SIDES;
  const side: Side = dot(surface.normal, right) < 0 ? 'R' : 'L';
  return met[side] ? [side] : [];
}

function lingering(by: Fender, feeling: Feeling, before: Fend | null): Fend | null {
  if (!before || before.idle >= by.measures.staysFor) return null;
  const planted = Object.fromEntries(Object.entries(before.planted).filter(([side, point]) => feeling.held(`hand${side as Side}`)?.purpose === 'fend' && isInReach(by, feeling, side as Side, point)));
  return { ...before, planted, idle: before.idle + feeling.seconds };
}

function fendNext(by: Fender, feeling: Feeling, before: Fend | null): Fend | null {
  const { walker } = feeling;
  const { sees, furtherIn, facing } = by.measures;
  const isPushing = walker.blocked && walker.speed >= 0;
  const isClosing = walker.speed > sees.slowest;
  if (!isPushing && !isClosing) return lingering(by, feeling, before);
  const reach = Math.min(sees.farthest, WALL_ROOM.ahead + (isPushing ? furtherIn : 0) + Math.max(0, walker.speed) * sees.within);
  const kept = (side: Side): SurfacePoint | undefined => {
    const was = before?.planted[side];
    return was && isInReach(by, feeling, side, was) && isStillThere(by, feeling, was) ? was : undefined;
  };
  const found = (side: Side): SurfacePoint | undefined => kept(side) ?? aheadOf(by, feeling, side, reach);
  const met = before ? { L: before.sides.includes('L') ? found('L') : undefined, R: before.sides.includes('R') ? found('R') : undefined } : { L: found('L'), R: found('R') };
  const sides = before?.sides ?? sidesToward(met, walker.forward, standingFrame(walker.position, walker.forward).right, facing.square);
  if (sides.every((side) => met[side] === undefined)) return lingering(by, feeling, before);
  const planted = Object.fromEntries(sides.flatMap((side) => (met[side] ? [[side, met[side]]] : [])));
  return { sides, planted, idle: 0 };
}

export function createFending(measures: FendingMeasures = FENDING, build: Build = FIGURE): TouchSource {
  let fend: Fend | null = null;
  return {
    wishes: (feeling) => {
      fend = fendNext({ measures, build }, feeling, fend);
      if (!fend) return [];
      const { walker } = feeling;
      const { up, right } = standingFrame(walker.position, walker.forward);
      const { up: upward, in: inward } = measures.fingers;
      const press = walker.blocked ? measures.press.pushing : measures.press.meeting;
      return SIDES.flatMap((side): readonly TouchWish[] => {
        const point = fend!.planted[side];
        const fingers = add(scale(up, upward), scale(right, -sideSign(side) * inward));
        return point ? [{ limb: `hand${side}`, at: point.at, normal: point.normal, press, purpose: 'fend', fingers }] : [];
      });
    },
    carry: (passage) => {
      fend = fend && { ...fend, planted: Object.fromEntries(Object.entries(fend.planted).map(([side, point]) => [side, carriedSurface(point, passage)])) };
    },
    keep: () => {
      const kept = fend;
      return () => {
        fend = kept;
      };
    },
  };
}
