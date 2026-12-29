/** @central The hollow in the wall of the rift that the hotel stands in, as air taken out of the stone of the rift. It is open to the front, arched over the roofs, a little wider than the walls so that no rock shows inside, and it leaves the root path that comes down to the terrace as it is. */
import type { Carver } from '../density/density-field.ts';
import { HOTEL, hotelSpotOf, riftSpotOf } from './hotel-measures.ts';

export const HOLLOW_FOR_HOTEL = {
  behind: 14.6,
  before: 15,
  half: 13.8,
  under: 1.6,
  walls: 14.4,
  crown: 6.4,
  soft: 0.6,
  beyond: 3,
  settles: { after: 1, by: 16 },
  path: { from: 6, climbs: 0.4, sinks: 1.5, opens: [-3.6, -2.2] },
} as const;

const H = HOLLOW_FOR_HOTEL;

const roofAt = (aside: number): number => H.walls + H.crown * Math.sqrt(Math.max(0, 1 - (aside / H.half) ** 2));

function groundAt(ahead: number, aside: number): number {
  const { from, climbs, sinks, opens: [open, shut] } = H.path;
  const byPath = Math.max(-H.under, Math.min(aside - from - H.under, climbs * aside - sinks));
  const share = Math.max(0, Math.min(1, (ahead - open) / (shut - open)));
  return byPath + (-H.under - byPath) * share * share * (3 - 2 * share);
}

const settled = (air: number): number => air - H.settles.by * Math.max(0, -air - H.settles.after) ** 2;

export const hotelAir = (x: number, y: number, z: number): number => {
  const [ahead, up, aside] = hotelSpotOf([x, y, z]);
  return settled(Math.min(H.behind - ahead, ahead + H.before, H.half - Math.abs(aside), (up - groundAt(ahead, aside)) * 0.9, (roofAt(aside) - up) * 0.7));
};

const [low, high] = [riftSpotOf([H.behind + H.beyond, -H.under - H.beyond, -H.half - H.beyond]), riftSpotOf([-H.before - H.beyond, H.walls + H.crown + 2 * H.beyond, H.half + H.beyond])] as const;

export const HOTEL_CARVER: Carver = { name: 'hotel', box: { min: low, max: high }, air: hotelAir, soft: H.soft };

export const standsInHotel = ([x, y, z]: readonly [number, number, number]): boolean => hotelAir(x, y, z) > -H.settles.after && hotelSpotOf([x, y, z])[0] > -HOTEL.terrace.out;

export const isByHotel = (spot: readonly [number, number, number], metres: number): boolean => spot.every((at, axis) => at > low[axis]! - metres && at < high[axis]! + metres);
