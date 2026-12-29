/** @central Where the telescope of the hotel is used from. It is found in the furniture, in whatever room it stands: where one stands before it, where the eye goes, which way it looks, and the open air before the nearest window of that room, where its lens hangs when it is let go. */
import { distanceBetween, normalize, sub, type Vec3 } from '../../math/vec3.ts';
import { middleOf } from '../burrow/index.ts';
import type { RootSpace } from '../roots/root-space.ts';
import { HOTEL_FURNITURE } from './hotel-furniture.ts';
import { HOTEL_RECIPE, type HotelSpot } from './hotel-measures.ts';
import { cellNamed, HOTEL_WINDOWS } from './hotel-plan.ts';
import { hotelFrame, worldOfHotel } from './hotel-site.ts';
import { TELESCOPE } from './hotel-wonders.ts';

export const TELESCOPE_SITE = { before: 0.85, eyeUp: 0.2, eyeBehind: 0.5, lensOut: 1.6, lensUp: 0.55 } as const;

export interface TelescopeSite {
  readonly foot: Vec3;
  readonly eyepiece: Vec3;
  readonly looks: Vec3;
  readonly lens: Vec3;
}

export function telescopeOfHotel(space: Pick<RootSpace, 'worldOf' | 'across' | 'inward'>): TelescopeSite | undefined {
  const { before, eyeUp, eyeBehind, lensOut, lensUp } = TELESCOPE_SITE;
  const [found] = [...HOTEL_FURNITURE].flatMap(([room, { stands }]) => stands.filter(({ name }) => name === TELESCOPE).map((stand) => ({ room, stand })));
  if (!found) return undefined;
  const { room, stand } = found;
  const [ahead, aside] = [middleOf(stand, 0), middleOf(stand, 2)];
  const [window] = HOTEL_WINDOWS.filter(({ cell }) => cell === room).sort((one, other) => Math.abs(one.at[2] - aside) - Math.abs(other.at[2] - aside));
  if (!window) return undefined;
  const frame = hotelFrame(space);
  const place = (spot: HotelSpot): Vec3 => worldOfHotel(frame, spot);
  const inward = Math.sign(ahead - window.at[0]);
  const eyepiece = place([ahead + inward * eyeBehind, stand.low[1] + eyeUp, aside]);
  const outside = place([window.at[0] - inward * lensOut, window.at[1] + HOTEL_RECIPE.window.tall * lensUp, window.at[2]]);
  return { foot: place([ahead + inward * before, cellNamed(room).low[1], aside]), eyepiece, looks: normalize(sub(place([ahead - inward, stand.low[1] + eyeUp, aside]), place([ahead, stand.low[1] + eyeUp, aside]))), lens: outside };
}

export const isAtTelescope = ({ foot }: TelescopeSite, feet: Vec3, reach: number): boolean => distanceBetween(foot, feet) < reach;

