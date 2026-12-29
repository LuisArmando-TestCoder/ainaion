/** @central How a hotel is grown: its recipe and the wishes of its rooms, given to world/burrow with the bare walls of the rift as the rock. It takes seconds, so the page never does it. `node scripts/grow-hotel.mjs` writes what grew into hotel-grown.ts, and tests/hotel-grown.test.ts fails when the two part. */
import { type Burrow, growBurrow } from '../burrow/index.ts';
import { bareWall } from '../roots/bare-wall.ts';
import { type HotelName, placingOf, recipeOf } from './hotel-measures.ts';
import { HOTEL_STYLES } from './hotel-styles.ts';

export function growHotel(name: HotelName): Burrow {
  const { inRift } = placingOf(name);
  return growBurrow(recipeOf(name), HOTEL_STYLES[name].rooms.map(({ name: room, room: wish }) => ({ name: room, ...wish })), (spot) => bareWall(...inRift(spot)));
}
