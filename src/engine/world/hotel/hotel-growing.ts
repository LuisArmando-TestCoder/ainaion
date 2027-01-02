/** @central How a hotel is grown: its recipe and the wishes of its rooms, given to world/burrow with the bare walls of the rift as the rock. It takes seconds, so the page never does it. `node scripts/grow-hotel.mjs` writes what grew into hotel-grown.ts, and tests/hotel-grown.test.ts fails when the two part. */
import { type Burrow, growBurrow, planBurrow, type Rock } from '../burrow/index.ts';
import { bareWall } from '../roots/bare-wall.ts';
import { HOTEL_SITES, type HotelName, type HotelSite, placingOf, recipeOf } from './hotel-measures.ts';
import { plannedHouse } from './hotel-planned.ts';
import { HOTEL_STYLES } from './hotel-styles.ts';

export function growHotel(name: HotelName): Burrow {
  const { inRift } = placingOf(name);
  const { picture }: HotelSite = HOTEL_SITES[name];
  const [recipe, style] = [recipeOf(name), HOTEL_STYLES[name]];
  const rock: Rock = (spot) => bareWall(...inRift(spot));
  return picture ? planBurrow(recipe, plannedHouse(picture, recipe, style), rock) : growBurrow(recipe, style.rooms.map(({ name: room, room: wish }) => ({ name: room, ...wish })), rock);
}
