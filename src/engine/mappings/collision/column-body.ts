/** @central A body whose skin is laid in columns round an upright line, as every rock is: ring above ring, and the same flat faces between them that are drawn. A ledge may stand out over the foot of a cliff and a joint may cut into it, and both are felt, because a point is held against the faces level with it and not against the highest stone over it. Only the faces between the columns beside the point are ever looked at, so a whole mountain costs what one stone costs. Columns are worked out the first time somebody is near them. */
import type { Vec3 } from '../../math/vec3.ts';
import { bounded, type LayeredBody, TOUCHED_BODY } from './body.ts';
import { metresToTriangle, rayMeets } from './triangles.ts';

export interface Columns {
  readonly rings: number;
  readonly around: number;
  readonly widest: number;
  readonly tall: number;
  readonly outAt: (ring: number, side: number) => number;
  readonly riseAt: (ring: number, side: number) => number;
  readonly isSettled?: (side: number) => boolean;
}

interface Wedge {
  readonly corners: Float64Array;
  readonly lowest: Float64Array;
  readonly highest: Float64Array;
}

type Face = readonly [one: number, other: number, third: number];

export const COLUMN_BODY = { rootsFrom: 0.02 } as const;

const FULL_TURN = 2 * Math.PI;
const CORNER = 3;

const facesOver = (ring: number): readonly [Face, Face] => {
  const [own, beside] = [ring * 2 * CORNER, (ring * 2 + 1) * CORNER];
  return [[own, beside, own + 2 * CORNER], [beside, beside + 2 * CORNER, own + 2 * CORNER]];
};

function wedgeOf({ rings, around, outAt, riseAt }: Columns, side: number): Wedge {
  const corners = new Float64Array(rings * 2 * CORNER);
  for (const beside of [0, 1]) {
    const angle = ((side + beside) / around) * FULL_TURN;
    for (let ring = 0; ring < rings; ring++) {
      const out = outAt(ring, (side + beside) % around);
      corners.set([Math.cos(angle) * out, riseAt(ring, (side + beside) % around), Math.sin(angle) * out], (ring * 2 + beside) * CORNER);
    }
  }
  const spans = (pick: (...rises: number[]) => number): Float64Array => Float64Array.from({ length: rings - 1 }, (_, ring) => pick(...[0, 1, 2, 3].map((corner) => corners[(ring * 2 + corner) * CORNER + 1]!)));
  return { corners, lowest: spans(Math.min), highest: spans(Math.max) };
}

function pastSkin({ corners, lowest, highest }: Wedge, [x, y, z]: Vec3, foot: number): number {
  const level = Math.max(y, corners[1]! + COLUMN_BODY.rootsFrom, corners[CORNER + 1]! + COLUMN_BODY.rootsFrom);
  const heart: Vec3 = [0, level, 0];
  const way: Vec3 = foot < TOUCHED_BODY.asksNoFurther ? [1, 0, 0] : [x / foot, 0, z / foot];
  let past = Infinity;
  for (let ring = 0; ring < lowest.length; ring++) {
    if (lowest[ring]! > level || highest[ring]! < level) continue;
    for (const face of facesOver(ring)) {
      const met = rayMeets(corners, heart, way, ...face);
      const gap = foot - Math.abs(met);
      if (met !== 0 && Math.abs(gap) < Math.abs(past)) past = met < 0 ? gap : -gap;
    }
  }
  return past;
}

function nearestFace({ corners, lowest, highest }: Wedge, at: Vec3, within: number): number {
  let least = within;
  for (let ring = 0; ring < lowest.length; ring++) {
    if (lowest[ring]! > at[1] + least || highest[ring]! < at[1] - least) continue;
    for (const face of facesOver(ring)) least = Math.min(least, metresToTriangle(corners, ...at, ...face));
  }
  return least;
}

export function columnBody(columns: Columns): LayeredBody {
  const { around, widest, tall } = columns;
  const known = new Map<number, { readonly wedge: Wedge; readonly isSettled: boolean }>();
  const isSettled = (side: number): boolean => columns.isSettled === undefined || (columns.isSettled(side) && columns.isSettled((side + 1) % around));
  const wedgeAt = (side: number): Wedge => {
    const turned = (side + around) % around;
    const before = known.get(turned);
    if (before && (before.isSettled || !isSettled(turned))) return before.wedge;
    const wedge = wedgeOf(columns, turned);
    known.set(turned, { wedge, isSettled: isSettled(turned) });
    return wedge;
  };
  const wide = FULL_TURN / around;
  return bounded([0, tall / 2, 0], Math.hypot(widest, tall / 2), (at, within) => {
    const foot = Math.hypot(at[0], at[2]);
    const beyond = Math.max(foot - widest, at[1] - tall);
    if (beyond > 0) return beyond;
    const turn = foot < TOUCHED_BODY.asksNoFurther ? 0 : ((Math.atan2(at[2], at[0]) / FULL_TURN + 1) % 1) * around;
    const side = Math.floor(turn);
    const past = pastSkin(wedgeAt(side), at, foot);
    const nearer = Math.min(turn - side, side + 1 - turn);
    const unseenPast = (wedges: number): number => foot * Math.sin(Math.min(Math.PI / 2, (wedges + nearer) * wide));
    if (within <= TOUCHED_BODY.asksNoFurther) return Math.sign(past) * Math.min(Math.abs(past), within);
    let least = nearestFace(wedgeAt(side), at, Math.min(Math.abs(past), within));
    for (let wedges = 1; wedges * 2 < around; wedges++) {
      if (unseenPast(wedges - 1) >= least) break;
      least = nearestFace(wedgeAt(side - wedges), at, nearestFace(wedgeAt(side + wedges), at, least));
      if (within < Infinity) return Math.sign(past) * Math.min(least, unseenPast(wedges));
    }
    return Math.sign(past) * least;
  });
}
