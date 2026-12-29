/** @central How much of the open world shows from within walls, for any building. `outlookThrough` takes the openings of a room as polygons in the world and gives the part of the picture that holds every one of them in view, null when none is, so nothing hidden behind the walls has to be drawn. */
import type { Vec3 } from '../math/vec3.ts';
import { type Projected, projected, type ScreenRegion } from './portal.ts';

const NEAREST = 1e-3;
const MARGIN = 0.01;

export type Opening = readonly Vec3[];

function beforeEye(corners: readonly Projected[]): readonly Projected[] {
  return corners.flatMap((from, index) => {
    const to = corners[(index + 1) % corners.length]!;
    const isBefore = from[2] > NEAREST;
    if (isBefore === to[2] > NEAREST) return isBefore ? [from] : [];
    const share = (NEAREST - from[2]) / (to[2] - from[2]);
    const crossing: Projected = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, NEAREST];
    return isBefore ? [from, crossing] : [crossing];
  });
}

const within = (share: number): number => Math.max(0, Math.min(1, share));

function regionOf(corners: readonly Projected[]): ScreenRegion | null {
  if (corners.length === 0) return null;
  const across = corners.map(([x, , w]) => x / w / 2 + 0.5);
  const down = corners.map(([, y, w]) => 0.5 - y / w / 2);
  const region = { left: within(Math.min(...across) - MARGIN), top: within(Math.min(...down) - MARGIN), right: within(Math.max(...across) + MARGIN), bottom: within(Math.max(...down) + MARGIN) };
  return region.right > region.left && region.bottom > region.top ? region : null;
}

const joined = (one: ScreenRegion, other: ScreenRegion): ScreenRegion => ({ left: Math.min(one.left, other.left), top: Math.min(one.top, other.top), right: Math.max(one.right, other.right), bottom: Math.max(one.bottom, other.bottom) });

export const outlookThrough = (openings: readonly Opening[], viewProjection: ArrayLike<number>): ScreenRegion | null =>
  openings.map((opening) => regionOf(beforeEye(opening.map((corner) => projected(viewProjection, corner)))))
    .reduce((whole, region) => (whole && region ? joined(whole, region) : whole ?? region), null);
