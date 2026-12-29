/** @central What stands and hangs in the rooms of the hotel, room by room: blocks for all that is sawn, turned pieces for all that is round, and the lamps that light a room. A piece belongs to one room and is only ever made, drawn or lit with it. Guest rooms are laid out by their own dice, mirrored from one to the next, with other cloths, books and pictures. */
import { type Block, HOTEL, type HotelSpot } from './hotel-measures.ts';
import { type Cell, HOTEL_CELLS } from './hotel-cells.ts';
import { around, bed, bench, candle, chair, chandelier, type Furnished, type Furnishing, lantern, pillar, type Placed, placedIn, plant, shelf, standing, table, together } from './hotel-pieces.ts';

export const MOST_LAMPS = 4;
export const MOST_SHADES = 12;

export const HOTEL_LIGHTS = { room: 7, corridor: 4.2, hall: 21, sconce: 5, hearth: 5, dining: 8, library: 11, stairs: 9 } as const;

export const HOTEL_HEARTH = { ahead: 1.46, embers: 0.24 } as const;

const PLASTER = 0.03;

const laid = (...blocks: Furnished['blocks']): Furnishing => ({ blocks });
const thing = (name: string, ...blocks: Furnished['blocks']): Furnished => standing(name, laid(...blocks));

function guestRoom({ low, high, dice }: Cell): Furnished {
  const way = dice > 0.5 ? 1 : -1;
  const middle = (low[2] + high[2]) / 2;
  const half = (high[2] - low[2]) / 2;
  const floor = low[1];
  const place = placedIn(floor, middle, way);
  const head = high[0] - 0.75;
  const desk = low[0] + 0.95;
  const spot = (ahead: number, up: number, aside: number): HotelSpot => [ahead, floor + up, middle + way * aside];
  return together([
    bed(place, head, half - PLASTER),
    thing('night table', place([head, high[0] - 0.12], [0, 0.55], [half - 0.55, half - PLASTER], 'wood', 'shades')),
    table(place, desk, -half + 0.55, 0.95, 0.6),
    chair(place, desk + 0.02, -half + 1.1, 1),
    shelf(place, [low[0] + 1.95, low[0] + 2.95], [-half + 0.01, -half + 0.29], 1.95),
    laid(place([2.1, 3.9], [0, 0.012], [-0.62, 0.5], 'rug', 'soft')),
    thing('picture', place([2.7, 3.35], [1.35, 1.85], [half - 0.022, half], 'darkwood', 'soft'), place([2.75, 3.3], [1.4, 1.8], [half - 0.029, half - 0.02], 'picture', 'soft')),
    thing('books', place([desk - 0.12, desk + 0.14], [0.77, 0.81], [-half + 0.42, -half + 0.6], 'quilt', 'soft'), place([desk - 0.1, desk + 0.12], [0.81, 0.84], [-half + 0.44, -half + 0.58], 'linen', 'soft')),
    candle(spot(desk - 0.32, 0.77, -half + 0.42)),
    plant(spot(low[0] + 0.35, 0, half - 0.4), 0.9),
    lantern(spot(2.75, 2.1, 0), high[1] - floor - 2.1, HOTEL_LIGHTS.room),
  ]);
}

const wallLamp = (at: HotelSpot, power: number): Furnished => lantern(at, 0.2, power);

function corridorThings({ low, high }: Cell): Furnished {
  const floor = low[1];
  const place = placedIn(floor, 0, 1);
  const long = high[2] - low[2];
  const lamps = long > 10 ? [-8.4, -2.8, 2.8, 8.4] : [(low[2] + high[2]) / 2 - 1.5, (low[2] + high[2]) / 2 + 1.5];
  const ends = [low[2] + 0.4, high[2] - 0.4].filter((aside) => Math.abs(aside) > HOTEL.half - 1);
  const pictures = lamps.filter((aside) => Math.abs(aside) > HOTEL.stairsHalf + 0.6);
  return together([
    ...lamps.map((aside) => wallLamp([6.3, floor + 2.35, aside], HOTEL_LIGHTS.corridor)),
    ...ends.map((aside) => plant([6.3, floor, aside], 1.5)),
    ...pictures.map((aside) => thing('picture', place([7.26, 7.3], [1.2, 2], around(aside, 1.1), 'darkwood', 'soft'), place([7.25, 7.27], [1.26, 1.94], around(aside, 0.98), 'picture', 'soft'))),
  ]);
}

function hearth(place: Placed, middle: number): Furnished {
  const { hall } = HOTEL;
  const [mantel, chimney, open, logs] = [0.83, 0.59, 0.49, 0.36];
  return standing('hearth', { lamps: [{ at: [middle, 0.5, -3.75], power: HOTEL_LIGHTS.hearth }], blocks: [
    ...[-0.6, 0.6].map((side) => place(around(middle + side, 0.22), [0, 1.5], [-hall, -3.6], 'carved', 'shades')),
    place([middle - mantel, middle + mantel], [1.5, 1.68], [-hall, -3.45], 'carved', 'shades'),
    place([middle - chimney, middle + chimney], [1.68, 5.6], [-hall, -3.85], 'ashlar', 'soft'),
    place([middle - open, middle + open], [0, 1.5], [-hall, -hall + 0.05], 'slate', 'soft'),
    place([middle - 0.91, middle + 0.91], [0, 0.06], [-3.6, -3.1], 'slate', 'soft'),
    ...[-0.25, 0, 0.22].map((side) => place(around(middle + side, 0.13), [0.1, 0.23], [-hall + 0.1, -3.72], 'darkwood', 'soft')),
    place([middle - logs, middle + logs], [0.22, 0.62], [-4.12, -4.04], 'fire', 'soft'),
  ] });
}

function hallThings(): Furnished {
  const place = placedIn(0, 0, 1);
  const under = HOTEL.storey - HOTEL.slab;
  const { hall } = HOTEL;
  return together([
    chandelier([2.9, 4.5, 0], 0.85, HOTEL.storey * 2 - HOTEL.slab - 4.5, HOTEL_LIGHTS.hall),
    ...[-3.6, 3.6].map((aside) => wallLamp([6.3, 2.3, aside], HOTEL_LIGHTS.sconce)),
    ...[-2.7, 2.7].map((aside) => pillar(5.45, aside, under)),
    ...[1.9, -1.9].map((aside) => plant([1, 0, aside], 1.5)),
    thing('reception', place([4.3, 4.9], [0, 1.05], [2.5, 3.75], 'panels', 'shades'), place([4.22, 4.98], [1.05, 1.12], [2.42, 3.8], 'wood', 'soft')),
    thing('guest book', place([4.5, 4.75], [1.12, 1.15], [3, 3.25], 'linen', 'soft')),
    candle([4.75, 1.12, 3.4]),
    standing('bell', { turned: [{ at: [4.6, 1.12, 2.8], paint: 'brass', outline: [[0.08, 0], [0.08, 0.02], [0.07, 0.05], [0.03, 0.08], [0.008, 0.1]] }] }),
    thing('key wall', place([5.1, 5.25], [1.35, 2.55], [3.05, hall], 'keys', 'soft')),
    hearth(place, HOTEL_HEARTH.ahead),
    chair(place, 0.86, -2.4, -1),
    chair(place, 2.26, -2.4, 1),
    laid(place([1.1, 4.4], [0, 0.012], [-1.5, 1.5], 'rug', 'soft')),
  ]);
}

const setting = (at: HotelSpot): readonly Furnished[] => [
  standing('plate', { turned: [{ at, paint: 'pottery', outline: [[0.06, 0], [0.1, 0.012], [0.125, 0.025], [0.09, 0.016], [0, 0.014]] }] }),
  standing('cup', { turned: [{ at: [at[0] + 0.2, at[1], at[2]], paint: 'brass', outline: [[0.035, 0], [0.01, 0.02], [0.01, 0.06], [0.04, 0.09], [0.035, 0.14]] }] }),
];

function diningThings({ low, high }: Cell): Furnished {
  const middle = (low[2] + high[2]) / 2;
  const place = placedIn(0, middle, 1);
  const seats = [1.9, 2.75, 4.55, 5.4];
  const tables = [-1.7, 1.7];
  return together([
    ...tables.flatMap((aside) => [
      chandelier([3.65, 2.15, middle + aside], 0.42, high[1] - 2.15, HOTEL_LIGHTS.dining),
      table(place, 3.65, aside, 4.4, 0.95),
      laid(place([1.45, 5.85], [0.77, 0.776], around(aside, 0.4), 'rug', 'soft')),
      ...[-0.78, 0.78].map((away) => bench(place, [1.5, 5.8], aside + away)),
      ...seats.flatMap((ahead) => [-0.3, 0.3].flatMap((away) => setting([ahead, 0.776, middle + aside + away]))),
    ]),
    shelf(place, [low[0] + 5.6, low[0] + 6.7], [-3.1, -2.8], 2),
  ]);
}

function libraryThings({ low, high }: Cell): Furnished {
  const middle = (low[2] + high[2]) / 2;
  const place = placedIn(0, middle, 1);
  const far = high[2] - middle;
  return together([
    chandelier([3.9, 2.2, middle], 0.5, high[1] - 2.2, HOTEL_LIGHTS.library),
    ...[0.7, 2.8, 4.9].map((ahead) => shelf(place, [ahead, ahead + 2], [far - 0.32, far - 0.01], 2.6)),
    ...[-2.9, -0.95, 1].map((aside) => shelf(place, [high[0] - 0.32, high[0] - 0.01], [aside, aside + 1.85], 2.6)),
    table(place, 3.9, 0, 1.9, 1),
    chair(place, 2.7, 0, -1),
    chair(place, 5.1, 0, 1),
    laid(place([2.1, 5.7], [0, 0.012], [-1.5, 1.5], 'rug', 'soft')),
    ...[[[3.5, 0.2, 0.77], [3.52, 0.17, 0.815]], [[4.3, -0.25, 0.77]]].map((pile) => thing('books', ...pile.map(([ahead, aside, up]) => place(around(ahead!, 0.3), [up!, up! + 0.045], around(aside!, 0.22), 'quilt', 'soft')))),
    candle([4, 0.77, middle + 0.3]),
    plant([low[0] + 0.4, 0, low[2] + 0.4], 1.3),
    standing('globe', { turned: [{ at: [4.6, 0.77, middle + 0.25], paint: 'brass', outline: [[0.09, 0], [0.02, 0.04], [0.02, 0.1], [0.1, 0.14], [0.14, 0.25], [0.1, 0.36], [0.02, 0.4]] }] }),
  ]);
}

const stairThings = ({ high }: Cell): Furnished => together([1.9, 5.3, 8.7, 12.1].map((up) => lantern([10.2, up + 0.55, 0], (up === 12.1 ? high[1] - up : 0.9) - 0.55, HOTEL_LIGHTS.stairs)));

export function furnished(cell: Cell): Furnished {
  switch (cell.kind) {
    case 'room': return guestRoom(cell);
    case 'corridor': return corridorThings(cell);
    case 'hall': return hallThings();
    case 'dining': return diningThings(cell);
    case 'library': return libraryThings(cell);
    case 'stairs': return stairThings(cell);
  }
}

export const HOTEL_FURNITURE: ReadonlyMap<string, Furnished> = new Map(HOTEL_CELLS.map((cell) => [cell.name, furnished(cell)]));

export const shadesOf = (cell: Cell): readonly Block[] => HOTEL_FURNITURE.get(cell.name)!.blocks.filter(({ shades }) => shades).slice(0, MOST_SHADES);
