/** @central The levels of the hotels, and how what is composed from them becomes furniture. Level 0 holds the single things and level 1 what is made of them; the folders are only numbers, and a new thing is added to a file in one of them. The engine composes them (mappings/levels), and here each thing that can draw itself does so where it came to stand. */
import { type Catalogue, catalogueOf, composing, type Composer, standingAt } from '../../mappings/levels/index.ts';
import { diceOf } from '../dice.ts';
import type { Furnishing, Room } from './hotel-pieces.ts';
import { type Draws, type HotelMapping, roomAt } from './level-piece.ts';
import { ALONG_WALLS } from './levels/0/along-walls.ts';
import { BEDS } from './levels/0/beds.ts';
import { OVERHEAD_AND_UNDERFOOT } from './levels/0/overhead-and-underfoot.ts';
import { POTS } from './levels/0/pots.ts';
import { SEATS } from './levels/0/seats.ts';
import { TABLE_THINGS } from './levels/0/table-things.ts';
import { TABLES } from './levels/0/tables.ts';
import { ROOMS } from './levels/1/gathering-room.ts';
import { LAID_TABLES } from './levels/1/laid-table.ts';
import { CORNERS } from './levels/1/corners.ts';

export const HOTEL_LEVELS: readonly (readonly HotelMapping[])[] = [
  [...SEATS, ...BEDS, ...TABLES, ...TABLE_THINGS, ...POTS, ...ALONG_WALLS, ...OVERHEAD_AND_UNDERFOOT],
  [...LAID_TABLES, ...CORNERS, ...ROOMS],
];

export const HOTEL_CATALOGUE: Catalogue<Draws> = catalogueOf(HOTEL_LEVELS);
export const HOTEL_COMPOSER: Composer<Draws> = composing(HOTEL_CATALOGUE, diceOf);

const SEEDS = 0x1000000;

export const seedOf = ({ cell: { dice } }: Room): number => Math.floor(dice * SEEDS);

export const composedRoom = (id: string) => (room: Room): readonly Furnishing[] => {
  const middle = roomAt(room, [room.deep / 2, 0, 0], 0);
  return HOTEL_COMPOSER.readDown(standingAt(HOTEL_CATALOGUE.named(id), seedOf(room))).flatMap(({ mapping: { made }, at, turn }) => (made ? [made(roomAt(middle, at, turn))] : []));
};
