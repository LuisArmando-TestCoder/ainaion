/** @central How much of the open world shows from inside the great hall. Its stained glass is solid, so whoever stands within sees out only through the doors, the round windows and the lattices. `hallOutlook` gives the part of the picture that holds every such opening in view, null when none is, and the whole picture to an eye that stands outside, so nothing hidden behind the walls has to be drawn. */
import type { Vec3 } from '../math/vec3.ts';
import { type Opening, outlookThrough } from './outlook.ts';
import { type ScreenRegion, WHOLE_SCREEN } from './portal.ts';
import { fromShrine, inShrine, isGlazed, isOpening, type Pane, SHRINE, SHRINE_WINDOWS, type Shrine } from './shrine.ts';

const { hall, well } = SHRINE;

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

export function hallOutlook(shrine: Shrine, eye: Vec3, viewProjection: ArrayLike<number>): ScreenRegion | null {
  if (!standsInHall(shrine, eye)) return WHOLE_SCREEN;
  return outlookThrough(HALL_OPENINGS.map((opening) => opening.map((corner) => fromShrine(shrine, corner))), viewProjection);
}
