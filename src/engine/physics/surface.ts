/** @central Feeling for a surface. `feel` goes from a point of open air toward a direction and says where it meets something solid and which way that surface looks, over a patch as wide as a palm, so that a pebble does not turn a hand and an edge too narrow to lean on is no surface at all. It knows no limb and no upward direction, so whatever can touch, on whatever side, with or without gravity, asks here. A Ground that has storeys, as caves and roots do, says itself what is solid; everywhere else all that lies under the ground is. Whoever walks is kept off a tree by a plain post, but a hand asks for the wood itself: where a Ground knows its `wood`, the post is air and the skin of the trunk is what is felt. */
import { firstTouch } from '../math/first-touch.ts';
import { stepDiary } from '../math/step-diary.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { FOOTING } from '../mappings/collision/index.ts';
import type { FeltAgain, FreeAt, Ground, StandingStones, StandingWood } from './walker.ts';

export const FEELING = { step: 0.1, looks: 0.15, thinnest: 0.004, settles: 0.0008, palm: 0.04, uneven: 0.12, fewest: 3, stillWithin: 0.001 } as const;

export interface SurfacePoint {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly gap: number;
}

export type IsIn = (point: Vec3) => boolean;

export interface Solid {
  (point: Vec3): boolean;
  readonly freeAt?: FreeAt | undefined;
  readonly isInLand?: IsIn | undefined;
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

const counted = (isIn: IsIn): IsIn => (point) => {
  stepDiary.asks();
  return isIn(point);
};

export const feltBy = (isIn: IsIn, { freeAt, isInLand, feltAgain }: Pick<Solid, 'freeAt' | 'isInLand' | 'feltAgain'>): Solid => Object.assign(counted(isIn), { freeAt, isInLand: isInLand && counted(isInLand), feltAgain });

const landIn = (ground: Solids): IsIn => (point) => {
  const { stones } = ground;
  const [high, direction] = [length(point), normalize(point)];
  const [floor, stoneTop] = [floorUnder(ground, direction), stones?.topAt(direction) ?? -Infinity];
  return high < stoneTop && floor <= stoneTop ? high < stones!.besideAt(direction) || stones!.holds(point) : high < floor;
};

export function solidIn(ground: Solids): Solid {
  const { isSolid, wood, freeAt, feltAgain } = ground;
  const felt = { freeAt, feltAgain: feltAgain?.of === ground.under ? feltAgain : undefined };
  if (isSolid) return feltBy(isSolid, felt);
  const isInLand = landIn(ground);
  return feltBy((point) => isInLand(point) || (wood?.holds(point) ?? false), { ...felt, isInLand });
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

type Shut = readonly [open: number, shut: number];

function shutByFlesh({ freeAt }: Solid, isIn: (metres: number) => boolean, at: (metres: number) => Vec3, reach: number): Shut | null {
  if (!freeAt) return null;
  const roomAt = (metres: number): number => freeAt(at(metres), Math.min(FEELING.looks, Math.max(FEELING.palm, reach - metres)));
  for (let [open, next] = [0, 0]; open < reach; ) {
    const touched = firstTouch(roomAt, next, reach, FEELING.thinnest);
    if (touched === null) return null;
    if (isIn(touched)) return [open, touched];
    [open, next] = [touched, Math.min(reach, touched + FEELING.thinnest)];
  }
  return null;
}

function shutByLand(isSolid: Solid, at: (metres: number) => Vec3, reach: number): Shut | null {
  const isIn = (isSolid.freeAt && isSolid.isInLand) ?? isSolid;
  const strides = Math.max(1, Math.ceil(reach / FEELING.step));
  for (let stride = 1; stride <= strides; stride++) if (isIn(at((reach * stride) / strides))) return [(reach * (stride - 1)) / strides, (reach * stride) / strides];
  return null;
}

function gapAskedToward(isSolid: Solid, from: Vec3, toward: Vec3, reach: number): number | null {
  const at = (metres: number): Vec3 => add(from, scale(toward, metres));
  const isIn = (metres: number): boolean => isSolid(at(metres));
  if (isIn(0)) return null;
  const flesh = shutByFlesh(isSolid, isIn, at, reach);
  const met = shutByLand(isSolid, at, flesh ? flesh[1] : reach) ?? flesh;
  if (!met) return null;
  let [open, shut] = met;
  while (shut - open > FEELING.settles) {
    const middle = (open + shut) / 2;
    if (isIn(middle)) shut = middle;
    else open = middle;
  }
  return open;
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
