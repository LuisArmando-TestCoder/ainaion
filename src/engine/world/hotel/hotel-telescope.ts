/** @central Where the telescope of the hotel is used from. It is found in the furniture, in whatever room it stands: where one stands before it, where the eye goes, which way it looks, and the open air before the nearest window of that room, where its lens hangs when it is let go. */
import { distanceBetween, normalize, sub, type Vec3 } from '../../math/vec3.ts';
import { middleOf } from '../burrow/index.ts';
import type { RootSpace } from '../roots/root-space.ts';
import type { HotelSpot } from './hotel-measures.ts';
import { TELESCOPE } from './hotel-wonders.ts';
import { HOTELS, worldOfHotel } from './hotels.ts';

export const TELESCOPE_SITE = { before: 0.85, eyeUp: 0.2, eyeBehind: 0.5, lensOut: 1.6, lensUp: 0.55 } as const;

export interface TelescopeSite {
  readonly foot: Vec3;
  readonly eyepiece: Vec3;
  readonly looks: Vec3;
  readonly lens: Vec3;
}

export function telescopeOfHotel(space: Pick<RootSpace, 'worldOf' | 'across' | 'inward'>): TelescopeSite | undefined {
  const { before, eyeUp, eyeBehind, lensOut, lensUp } = TELESCOPE_SITE;
  const [found] = HOTELS.flatMap((hotel) => [...hotel.furniture].flatMap(([room, { stands }]) => stands.filter(({ name }) => name === TELESCOPE).map((stand) => ({ hotel, room, stand }))));
  if (!found) return undefined;
  const { hotel, room, stand } = found;
  const [ahead, aside] = [middleOf(stand, 0), middleOf(stand, 2)];
  const [window] = hotel.windows.filter(({ cell }) => cell === room).sort((one, other) => Math.abs(one.at[2] - aside) - Math.abs(other.at[2] - aside));
  if (!window) return undefined;
  const frame = hotel.frameIn(space);
  const place = (spot: HotelSpot): Vec3 => worldOfHotel(frame, spot);
  const inward = Math.sign(ahead - window.at[0]);
  const eyepiece = place([ahead + inward * eyeBehind, stand.low[1] + eyeUp, aside]);
  const outside = place([window.at[0] - inward * lensOut, window.at[1] + hotel.recipe.window.tall * lensUp, window.at[2]]);
  return { foot: place([ahead + inward * before, hotel.cellNamed(room).low[1], aside]), eyepiece, looks: normalize(sub(place([ahead - inward, stand.low[1] + eyeUp, aside]), place([ahead, stand.low[1] + eyeUp, aside]))), lens: outside };
}

export const isAtTelescope = ({ foot }: TelescopeSite, feet: Vec3, reach: number): boolean => distanceBetween(foot, feet) < reach;

