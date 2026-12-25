/** @central How much of the open world shows from inside the great hall. Its stained glass is solid, so whoever stands within sees out only through the doors, the round windows and the lattices. `hallOutlook` gives the part of the picture that holds every such opening in view, null when none is, and the whole picture to an eye that stands outside, so nothing hidden behind the walls has to be drawn. */
import type { Vec3 } from '../math/vec3.ts';
import { type Projected, projected, type ScreenRegion, WHOLE_SCREEN } from './portal.ts';
import { fromShrine, inShrine, isGlazed, isOpening, type Pane, SHRINE, SHRINE_WINDOWS, type Shrine } from './shrine.ts';

const { hall, well } = SHRINE;
const NEAREST = 1e-3;
const MARGIN = 0.01;

type Opening = readonly Vec3[];

const isOpen = (pane: Pane): boolean => isOpening(pane) && !isGlazed(pane);

function openingsIn(panes: readonly Pane[], onWall: (along: number, height: number) => Vec3): readonly Opening[] {
  return panes.filter(isOpen).map(({ along, half, low, tall }) => [onWall(along - half, low), onWall(along + half, low), onWall(along + half, low + tall), onWall(along - half, low + tall)]);
}

const { front, back, aside, highFront, highBack, highAside, well: wellRow } = SHRINE_WINDOWS;
export const HALL_OPENINGS: readonly Opening[] = [
  ...openingsIn([...front, ...highFront], (along, height) => [hall.front, height, along]),
  ...openingsIn([...back, ...highBack], (along, height) => [-hall.front, height, along]),
  ...[1, -1].flatMap((sign) => openingsIn([...aside, ...highAside], (along, height) => [along, height, sign * hall.side])),
  ...[1, -1].flatMap((sign) => [...openingsIn(wellRow, (along, height) => [sign * well.front, height, along]), ...openingsIn(wellRow, (along, height) => [along, height, sign * well.side])]),
];

export function standsInHall(shrine: Shrine, eye: Vec3): boolean {
  const [ahead, height, side] = inShrine(shrine, eye);
  const room = height < hall.tall ? hall : well;
  return height > 0 && height < well.tall && Math.abs(ahead) < room.front && Math.abs(side) < room.side;
}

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

export function hallOutlook(shrine: Shrine, eye: Vec3, viewProjection: ArrayLike<number>): ScreenRegion | null {
  if (!standsInHall(shrine, eye)) return WHOLE_SCREEN;
  return HALL_OPENINGS.map((opening) => regionOf(beforeEye(opening.map((corner) => projected(viewProjection, fromShrine(shrine, corner))))))
    .reduce((whole, region) => (whole && region ? joined(whole, region) : whole ?? region), null);
}
