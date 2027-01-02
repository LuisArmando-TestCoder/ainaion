/** @central Feeling for a surface. `feel` goes from a point of open air toward a direction and says where it meets something solid and which way that surface looks, over a patch as wide as a palm, so that a pebble does not turn a hand and an edge too narrow to lean on is no surface at all. It knows no limb and no upward direction, so whatever can touch, on whatever side, with or without gravity, asks here. A Ground that has storeys, as caves and roots do, says itself what is solid; everywhere else all that lies under the ground is. Whoever walks is kept off a tree by a plain post, but a hand asks for the wood itself: where a Ground knows its `wood`, the post is air and the skin of the trunk is what is felt. */
import { stepDiary } from '../math/step-diary.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { FOOTING } from '../mappings/collision/index.ts';
import type { FeltAgain, FreeAt, Ground, StandingStones, StandingWood } from './walker.ts';

export const FEELING = { step: 0.1, thinnest: 0.004, ends: 1e-9, halvings: 7, palm: 0.04, uneven: 0.12, fewest: 3, stillWithin: 0.001 } as const;

export interface SurfacePoint {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly gap: number;
}

export interface Solid {
  (point: Vec3): boolean;
  readonly freeAt?: FreeAt | undefined;
  readonly feltAgain?: FeltAgain | undefined;
}
export type Feel = (from: Vec3, toward: Vec3, reach: number) => SurfacePoint | null;

export const woodWhile = ({ isPost, holds, carries }: StandingWood, isThere: () => boolean): StandingWood => ({ isPost: (direction) => isThere() && isPost(direction), holds: (point) => isThere() && holds(point), ...(carries && { carries: (point) => (isThere() ? carries(point) : undefined) }) });

export const stonesWhile = ({ topAt, besideAt, topOver, holds, bears, near, layAhead }: StandingStones, isThere: () => boolean): StandingStones => ({
  topAt: (direction) => (isThere() ? topAt(direction) : -Infinity),
  besideAt: (direction) => (isThere() ? besideAt(direction) : -Infinity),
  topOver: (floor, standing) => (isThere() ? topOver(floor, standing) : -Infinity),
  holds: (point) => isThere() && holds(point),
  bears: (point) => isThere() && bears(point),
  near: (direction, metres) => isThere() && near(direction, metres),
  layAhead: (at) => {
    if (isThere()) layAhead(at);
  },
});

export type Solids = Pick<Ground, 'under' | 'isSolid' | 'beneathTrees' | 'wood' | 'stones' | 'freeAt' | 'feltAgain'>;

export const floorUnder = ({ under, beneathTrees, wood }: Solids, direction: Vec3): number => (beneathTrees && wood?.isPost(direction) ? beneathTrees : under)(direction).radius;

export const feltBy = (isIn: (point: Vec3) => boolean, freeAt: FreeAt | undefined, feltAgain?: FeltAgain): Solid => Object.assign((point: Vec3) => {
  stepDiary.asks();
  return isIn(point);
}, { freeAt, feltAgain });

export function solidIn(ground: Solids): Solid {
  const { isSolid, wood, stones, freeAt, feltAgain } = ground;
  return feltBy(isSolid ?? ((point) => {
    const [high, direction] = [length(point), normalize(point)];
    const [floor, stoneTop] = [floorUnder(ground, direction), stones?.topAt(direction) ?? -Infinity];
    const isInLand = high < stoneTop && floor <= stoneTop ? high < stones!.besideAt(direction) || stones!.holds(point) : high < floor;
    return isInLand || (wood?.holds(point) ?? false);
  }), freeAt, feltAgain?.of === ground.under ? feltAgain : undefined);
}

function withRoomUnderStones(land: Ground, standing: () => Vec3): Ground {
  const { stones } = land;
  if (!stones) return land;
  return {
    ...land,
    under: (direction) => {
      const whole = land.under(direction);
      const from = standing();
      const level = length(from) + FOOTING.stepsOnto;
      if (whole.radius <= level || stones.topAt(direction) < whole.radius) return whole;
      const beside = stones.besideAt(direction);
      const top = stones.topOver(scale(normalize(direction), beside), from);
      return top > level ? whole : { radius: Math.max(beside, top) };
    },
  };
}

export function withRoomUnderfoot(land: Ground, standing: () => Vec3): Ground {
  const { underfoot } = land;
  if (!underfoot) return withRoomUnderStones(land, standing);
  const roomy = withRoomUnderStones({ ...land, under: underfoot.beneath }, standing);
  return {
    ...roomy,
    under: (direction) => {
      const { radius } = roomy.under(direction);
      return { radius: Math.max(radius, underfoot.topOver(scale(normalize(direction), radius), standing())) };
    },
  };
}

export const gapToward = (isSolid: Solid, from: Vec3, toward: Vec3, reach: number): number | null => {
  const afresh = (): number | null => gapAskedToward(isSolid, from, toward, reach);
  return isSolid.feltAgain ? isSolid.feltAgain.gap(from, toward, reach, { afresh, isStill: (gap) => isGapStill(isSolid, from, toward, reach, gap) }) : afresh();
};

function isGapStill(isSolid: Solid, from: Vec3, toward: Vec3, reach: number, gap: number | null): boolean {
  const isIn = (metres: number): boolean => isSolid(add(from, scale(toward, metres)));
  if (gap === null) return [0, 0.5, 1].every((share) => !isIn(reach * share));
  return isIn(gap + FEELING.stillWithin) && !isIn(Math.max(0, gap - FEELING.stillWithin));
}

function gapAskedToward(isSolid: Solid, from: Vec3, toward: Vec3, reach: number): number | null {
  const stride = reach / Math.max(1, Math.ceil(reach / FEELING.step));
  const stepFrom = (metres: number): number | null => {
    const at = add(from, scale(toward, metres));
    const free = isSolid.freeAt?.(at, stride) ?? stride;
    return isSolid(at) ? null : Math.min(stride, Math.max(FEELING.thinnest, free));
  };
  const first = stepFrom(0);
  if (first === null) return null;
  for (let [metres, next] = [0, first]; metres < reach - FEELING.ends; ) {
    const step = stepFrom(next);
    if (step !== null) {
      [metres, next] = [next, next + step];
      continue;
    }
    let [open, shut] = [metres, next];
    for (let halving = 0; halving < FEELING.halvings; halving++) {
      const middle = (open + shut) / 2;
      if (isSolid(add(from, scale(toward, middle)))) shut = middle;
      else open = middle;
    }
    return open;
  }
  return null;
}

function slopeAcross(before: number | null, middle: number, after: number | null): number {
  if (before !== null && after !== null) return (after - before) / (2 * FEELING.palm);
  if (after !== null) return (after - middle) / FEELING.palm;
  return before === null ? 0 : (middle - before) / FEELING.palm;
}

export function createFeel(isSolid: Solid): Feel {
  return (from, toward, reach) => {
    const middle = gapToward(isSolid, from, toward, reach);
    if (middle === null) return null;
    const across = anyPerpendicular(toward);
    const along = cross(toward, across);
    const close = Math.max(0, middle - FEELING.uneven);
    const beside = (axis: Vec3, by: number): number | null => {
      const gap = gapToward(isSolid, add(add(from, scale(axis, by)), scale(toward, close)), toward, 2 * FEELING.uneven);
      return gap === null ? null : close + gap;
    };
    const { palm, fewest } = FEELING;
    const [left, right, below, above] = [beside(across, -palm), beside(across, palm), beside(along, -palm), beside(along, palm)] as const;
    const met = [left, right, below, above].filter((gap) => gap !== null);
    if (met.length < fewest) return null;
    const tangents = [add(across, scale(toward, slopeAcross(left, middle, right))), add(along, scale(toward, slopeAcross(below, middle, above)))] as const;
    const facing = normalize(cross(tangents[0], tangents[1]));
    const gap = [middle, ...met].reduce((sum, each) => sum + each, 0) / (met.length + 1);
    return { at: add(from, scale(toward, gap)), normal: dot(facing, toward) > 0 ? scale(facing, -1) : facing, gap };
  };
}

export const alongSurface = (v: Vec3, normal: Vec3): Vec3 => tangentPart(v, normal);

export const metresOver = (point: Vec3, { at, normal }: Pick<SurfacePoint, 'at' | 'normal'>): number => dot(sub(point, at), normal);
