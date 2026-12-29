/** @central Hands that go out before the body strikes. He sees the wall he is walking into, and as long before he meets it as it takes to raise an arm the hands go to it: both when he meets it squarely, the one on its side when he runs into it at a slant. They stay planted where they first touched for as long as he presses on, and a moment longer. Which hands they are is settled when they go out and not asked again, so he never changes hands against one wall. A place his arm cannot get to once he has come to a stop, or that he has all but passed, is let go of. */
import { standingFrame } from '../anim/dodging.ts';
import { LIMB, SIDES, sideSign, type Side } from '../body/anatomy.ts';
import { add, distanceBetween, dot, scale, sub, type Vec3 } from '../math/vec3.ts';
import { carriedSurface, wristFor, type Feeling, type TouchWish, type TouchSource } from './touching.ts';
import type { SurfacePoint } from './surface.ts';
import { WALL_ROOM } from './walker.ts';

export const FENDING = {
  heights: [1.3, 1.05],
  apart: LIMB.shoulderHalfWidth + 0.02,
  sees: { within: 0.42, slowest: 0.3, farthest: 2.2 },
  facing: { least: 0.3, square: 0.82 },
  overhang: 0.7,
  replants: 0.22,
  shoulder: { high: 1.33, reach: 0.47 },
  tooNear: 0.14,
  staysFor: 0.5,
  fingers: { up: 1, in: 0.18 },
  press: { meeting: 0.3, pushing: 0.8 },
} as const;

interface Fend {
  readonly sides: readonly Side[];
  readonly planted: Readonly<Partial<Record<Side, SurfacePoint>>>;
  readonly idle: number;
}

function isInReach({ walker }: Feeling, side: Side, { at, normal }: SurfacePoint): boolean {
  const { up, right } = standingFrame(walker.position, walker.forward);
  const shoulder = add(walker.position, add(scale(up, FENDING.shoulder.high), scale(right, sideSign(side) * LIMB.shoulderHalfWidth)));
  const ahead = dot(sub(at, walker.position), walker.forward);
  return ahead > FENDING.tooNear && (!walker.blocked || distanceBetween(shoulder, wristFor({ at, normal, fingers: up }, 'fend')) < FENDING.shoulder.reach);
}

function aheadOf(feeling: Feeling, side: Side, reach: number): SurfacePoint | undefined {
  const { walker, feel } = feeling;
  const { up, right } = standingFrame(walker.position, walker.forward);
  const aside = scale(right, sideSign(side) * FENDING.apart);
  for (const height of FENDING.heights) {
    const met = feel(add(walker.position, add(scale(up, height), aside)), walker.forward, reach);
    if (met && Math.abs(dot(met.normal, up)) < FENDING.overhang && -dot(met.normal, walker.forward) > FENDING.facing.least && isInReach(feeling, side, met)) return met;
  }
  return undefined;
}

function sidesToward(met: Readonly<Record<Side, SurfacePoint | undefined>>, forward: Vec3, right: Vec3): readonly Side[] {
  const { L, R } = met;
  const surface = L && R ? (L.gap < R.gap ? L : R) : (L ?? R);
  if (!surface) return [];
  if (L && R && -dot(surface.normal, forward) > FENDING.facing.square) return SIDES;
  const side: Side = dot(surface.normal, right) < 0 ? 'R' : 'L';
  return met[side] ? [side] : [];
}

function fendNext(feeling: Feeling, before: Fend | null): Fend | null {
  const { walker, seconds } = feeling;
  const { sees, staysFor, replants } = FENDING;
  const isPushing = walker.blocked && walker.speed >= 0;
  const isClosing = walker.speed > sees.slowest;
  if (!isPushing && !isClosing) return before && before.idle < staysFor ? { ...before, idle: before.idle + seconds } : null;
  const reach = Math.min(sees.farthest, WALL_ROOM.ahead + (isPushing ? replants : 0) + Math.max(0, walker.speed) * sees.within);
  const met = { L: aheadOf(feeling, 'L', reach), R: aheadOf(feeling, 'R', reach) };
  const sides = before?.sides ?? sidesToward(met, walker.forward, standingFrame(walker.position, walker.forward).right);
  if (sides.every((side) => met[side] === undefined)) return before && before.idle < staysFor ? { ...before, idle: before.idle + seconds } : null;
  const planted = Object.fromEntries(sides.flatMap((side) => {
    const [was, now] = [before?.planted[side], met[side]];
    const point = was && isInReach(feeling, side, was) && (!now || distanceBetween(was.at, now.at) < replants) ? was : now;
    return point ? [[side, point]] : [];
  }));
  return { sides, planted, idle: 0 };
}

export function createFending(): TouchSource {
  let fend: Fend | null = null;
  return {
    wishes: (feeling) => {
      fend = fendNext(feeling, fend);
      if (!fend) return [];
      const { walker } = feeling;
      const { up, right } = standingFrame(walker.position, walker.forward);
      const { up: upward, in: inward } = FENDING.fingers;
      const press = walker.blocked ? FENDING.press.pushing : FENDING.press.meeting;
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
