/** @central How the hotel is grown: its recipe and the wishes of its rooms, given to world/burrow with the bare walls of the rift as the rock. It takes seconds, so the page never does it. `node scripts/grow-hotel.mjs` writes what grew into hotel-grown.ts, and tests/hotel-grown.test.ts fails when the two part. */
import { type Burrow, growBurrow } from '../burrow/index.ts';
import { bareWall } from '../roots/bare-wall.ts';
import { HOTEL_RECIPE, riftSpotOf } from './hotel-measures.ts';
import { HOTEL_THEMES } from './hotel-themes.ts';

export const growHotel = (): Burrow => growBurrow(HOTEL_RECIPE, HOTEL_THEMES.map(({ name, room }) => ({ name, ...room })), (spot) => bareWall(...riftSpotOf(spot)));
