/** @central What stands and hangs in the rooms of the hotel, room by room: blocks for all that is sawn, turned pieces for all that is round, and the lamps that light a room. A piece belongs to one room and is only ever made, drawn or lit with it. Guest rooms are laid out by their own dice, mirrored from one to the next, with other cloths, books and pictures. */
import { type Block, block, HOTEL, type HotelSpot } from './hotel-measures.ts';
import { type Cell, HOTEL_CELLS } from './hotel-cells.ts';
import type { HotelPaint } from './hotel-paints.ts';
import type { Solid } from './hotel-shell.ts';

export interface Turned {
  readonly at: HotelSpot;
  readonly paint: HotelPaint;
  readonly outline: readonly (readonly [radius: number, up: number])[];
}

export interface Lamp {
  readonly at: HotelSpot;
  readonly power: number;
}

export interface Furnished {
  readonly blocks: readonly (Solid & { readonly paint: HotelPaint })[];
  readonly turned: readonly Turned[];
  readonly lamps: readonly Lamp[];
}

export const MOST_LAMPS = 4;
export const MOST_SHADES = 12;

type Piece = Furnished['blocks'][number];
type Reach = readonly [number, number];
type Placed = (ahead: Reach, up: Reach, aside: Reach, paint: HotelPaint, manner?: 'solid' | 'soft' | 'shades') => Piece;

const together = (parts: readonly Partial<Furnished>[]): Furnished => ({ blocks: parts.flatMap(({ blocks = [] }) => blocks), turned: parts.flatMap(({ turned = [] }) => turned), lamps: parts.flatMap(({ lamps = [] }) => lamps) });

const placedIn = (floor: number, middle: number, way: 1 | -1): Placed => (ahead, up, aside, paint, manner = 'solid') => {
  const sides = [middle + way * aside[0], middle + way * aside[1]].sort((one, other) => one - other) as [number, number];
  return { ...block(ahead, [floor + up[0], floor + up[1]], sides), paint, isSoft: manner === 'soft', shades: manner === 'shades' };
};

const around = (at: number, wide: number): Reach => [at - wide / 2, at + wide / 2];

export const lantern = (at: HotelSpot, cord: number, power: number): Partial<Furnished> => ({
  turned: [
    { at, paint: 'glow', outline: [[0.02, -0.11], [0.085, -0.07], [0.1, 0], [0.085, 0.07], [0.03, 0.11]] },
    { at, paint: 'brass', outline: [[0.105, 0.075], [0.11, 0.1], [0.05, 0.15], [0.008, 0.17], [0.006, cord]] },
    { at, paint: 'brass', outline: [[0.02, -0.15], [0.09, -0.12], [0.1, -0.09], [0.088, -0.07]] },
  ],
  lamps: [{ at, power }],
});

const candle = (at: HotelSpot): readonly Turned[] => [
  { at, paint: 'brass', outline: [[0.07, 0], [0.07, 0.015], [0.02, 0.03], [0.02, 0.08], [0.04, 0.09]] },
  { at, paint: 'linen', outline: [[0.022, 0.09], [0.02, 0.24], [0.004, 0.25]] },
  { at, paint: 'glow', outline: [[0.004, 0.255], [0.014, 0.275], [0.002, 0.32]] },
];

const plant = (at: HotelSpot, tall: number): readonly Turned[] => [
  { at, paint: 'pottery', outline: [[0.12, 0], [0.19, 0.18], [0.2, 0.3], [0.17, 0.34], [0.15, 0.31]] },
  ...[0, 1, 2].map((nth): Turned => ({ at: [at[0] + 0.05 * (nth - 1), at[1] + 0.3 + nth * tall * 0.2, at[2] + 0.04 * (1 - nth)], paint: 'leaf', outline: [[0.02, 0], [0.24 - nth * 0.05, tall * 0.16], [0.17 - nth * 0.04, tall * 0.3], [0.01, tall * 0.42]] })),
];

function chair(place: Placed, ahead: number, aside: number, backs: 1 | -1): readonly Piece[] {
  const legs = [-0.17, 0.17].flatMap((one) => [-0.17, 0.17].map((other) => place(around(ahead + one, 0.045), [0, 0.44], around(aside + other, 0.045), 'darkwood', 'soft')));
  const back = ahead + backs * 0.19;
  return [
    ...legs,
    place(around(ahead, 0.44), [0.44, 0.49], around(aside, 0.42), 'wood', 'shades'),
    ...[-0.17, 0.17].map((other) => place(around(back, 0.045), [0.49, 1.05], around(aside + other, 0.045), 'darkwood', 'soft')),
    ...[0.62, 0.78, 0.94].map((up) => place(around(back, 0.025), [up, up + 0.08], around(aside, 0.34), 'wood', 'soft')),
  ];
}

function table(place: Placed, ahead: number, aside: number, long: number, wide: number): readonly Piece[] {
  return [
    ...[-1, 1].flatMap((one) => [-1, 1].map((other) => place(around(ahead + one * (long / 2 - 0.09), 0.08), [0, 0.72], around(aside + other * (wide / 2 - 0.09), 0.08), 'darkwood', 'soft'))),
    place(around(ahead, long - 0.12), [0.64, 0.72], around(aside, wide - 0.12), 'darkwood', 'soft'),
    place(around(ahead, long), [0.72, 0.77], around(aside, wide), 'wood', 'shades'),
  ];
}

function shelf(place: Placed, ahead: Reach, aside: Reach, tall: number): readonly Piece[] {
  const boards = Math.floor(tall / 0.36);
  const runs = aside[1] - aside[0] > ahead[1] - ahead[0] ? 'aside' : 'ahead';
  const inner = (reach: Reach): Reach => [reach[0] + 0.03, reach[1] - 0.03];
  return [
    place(ahead, [0, tall], aside, 'darkwood', 'shades'),
    place(runs === 'aside' ? [ahead[0] - 0.012, ahead[1] - 0.05] : inner(ahead), [0.05, boards * 0.36 - 0.02], runs === 'aside' ? inner(aside) : [aside[0] - 0.012, aside[1] - 0.05], 'books', 'soft'),
    place([ahead[0] - 0.05, ahead[1]], [tall, tall + 0.07], [aside[0] - 0.05, aside[1] + 0.05], 'wood', 'soft'),
  ];
}

function guestRoom({ low, high, dice }: Cell): Furnished {
  const way = dice > 0.5 ? 1 : -1;
  const middle = (low[2] + high[2]) / 2;
  const half = (high[2] - low[2]) / 2;
  const floor = low[1];
  const place = placedIn(floor, middle, way);
  const bed: Reach = [half - 1.05, half - 0.03];
  const head = high[0] - 0.75;
  const foot = head - 2;
  const posts = [foot + 0.04, head - 0.04].flatMap((ahead) => [bed[0] + 0.04, bed[1] - 0.04].map((aside) => place(around(ahead, 0.07), [0, 2.2], around(aside, 0.07), 'darkwood', 'soft')));
  const spot = (ahead: number, up: number, aside: number): HotelSpot => [ahead, floor + up, middle + way * aside];
  const desk = low[0] + 0.95;
  return together([
    { blocks: [
      ...posts,
      place([foot, head], [0.18, 0.4], bed, 'wood'),
      place([foot + 0.05, head - 0.05], [0.4, 0.6], [bed[0] + 0.03, bed[1] - 0.03], 'linen', 'shades'),
      place([foot + 0.03, head - 0.62], [0.42, 0.64], [bed[0] + 0.01, bed[1] - 0.01], 'quilt', 'soft'),
      place([head - 0.5, head - 0.12], [0.6, 0.72], [bed[0] + 0.14, bed[1] - 0.14], 'linen', 'soft'),
      place([head - 0.06, head], [0.4, 1.25], bed, 'wood', 'soft'),
      ...[foot + 0.04, head - 0.04].map((ahead) => place(around(ahead, 0.06), [2.14, 2.22], bed, 'darkwood', 'soft')),
      ...[bed[0] + 0.04, bed[1] - 0.04].map((aside) => place([foot, head], [2.14, 2.22], around(aside, 0.06), 'darkwood', 'soft')),
      place([foot + 0.02, head - 0.02], [2.22, 2.25], bed, 'quilt', 'soft'),
      place([head - 0.02, high[0] - 0.12], [0, 0.55], [half - 0.55, half - 0.03], 'wood', 'shades'),
      ...table(place, desk, -half + 0.55, 0.95, 0.6),
      ...chair(place, desk + 0.02, -half + 1.1, 1),
      ...shelf(place, [low[0] + 1.95, low[0] + 2.95], [-half + 0.01, -half + 0.29], 1.95),
      place([2.1, 3.9], [0, 0.012], [-0.62, 0.5], 'rug', 'soft'),
      place([2.7, 3.35], [1.35, 1.85], [half - 0.035, half], 'darkwood', 'soft'),
      place([2.75, 3.3], [1.4, 1.8], [half - 0.045, half - 0.03], 'picture', 'soft'),
      place([desk - 0.12, desk + 0.14], [0.77, 0.81], [-half + 0.42, -half + 0.6], 'quilt', 'soft'),
      place([desk - 0.1, desk + 0.12], [0.81, 0.84], [-half + 0.44, -half + 0.58], 'linen', 'soft'),
    ] },
    { turned: [...candle(spot(desk - 0.32, 0.77, -half + 0.42)), ...plant(spot(low[0] + 0.35, 0, half - 0.4), 0.9)] },
    lantern(spot(2.75, 2.1, 0), high[1] - floor - 2.1, 7),
  ]);
}

const wallLamp = (at: HotelSpot, power: number): Partial<Furnished> => lantern(at, 0.2, power);

function corridorThings({ low, high }: Cell): Furnished {
  const floor = low[1];
  const place = placedIn(floor, 0, 1);
  const long = high[2] - low[2];
  const lamps = long > 10 ? [-8.4, -2.8, 2.8, 8.4] : [(low[2] + high[2]) / 2 - 1.5, (low[2] + high[2]) / 2 + 1.5];
  const ends = [low[2] + 0.4, high[2] - 0.4].filter((aside) => Math.abs(aside) > HOTEL.half - 1);
  const pictures = lamps.filter((aside) => Math.abs(aside) > HOTEL.stairsHalf + 0.6);
  return together([
    ...lamps.map((aside) => wallLamp([6.3, floor + 2.35, aside], 4.2)),
    { turned: ends.flatMap((aside) => plant([6.3, floor, aside], 1.5)) },
    { blocks: pictures.flatMap((aside) => [place([7.26, 7.3], [1.2, 2], around(aside, 1.1), 'darkwood', 'soft'), place([7.25, 7.27], [1.26, 1.94], around(aside, 0.98), 'picture', 'soft')]) },
  ]);
}

const RING = Array.from({ length: 8 }, (_, nth) => (nth / 8) * 2 * Math.PI);

function chandelier([ahead, up, aside]: HotelSpot, wide: number, cord: number, power: number): Partial<Furnished> {
  return together([
    { turned: [
      { at: [ahead, up, aside], paint: 'brass', outline: [[wide + 0.03, -0.02], [wide + 0.05, 0.02], [wide - 0.03, 0.04], [wide - 0.05, 0], [wide + 0.03, -0.02]] },
      { at: [ahead, up, aside], paint: 'brass', outline: [[0.02, -0.2], [0.1, -0.1], [0.05, 0.05], [0.02, 0.4], [0.01, cord]] },
      ...RING.flatMap((turn) => candle([ahead + wide * Math.cos(turn), up + 0.02, aside + wide * Math.sin(turn)])),
    ] },
    { blocks: [
      { ...block([ahead - wide, ahead + wide], [up - 0.01, up + 0.02], around(aside, 0.04)), paint: 'brass', isSoft: true },
      { ...block(around(ahead, 0.04), [up - 0.01, up + 0.02], [aside - wide, aside + wide]), paint: 'brass', isSoft: true },
    ] },
    { lamps: [{ at: [ahead, up + 0.25, aside], power }] },
  ]);
}

const pillar = (ahead: number, aside: number, tall: number): Turned => ({ at: [ahead, 0, aside], paint: 'carved', outline: [[0.34, 0], [0.34, 0.12], [0.27, 0.2], [0.2, 0.32], [0.18, tall / 2], [0.17, tall - 0.4], [0.24, tall - 0.24], [0.33, tall - 0.12], [0.33, tall]] });

function hallThings(): Furnished {
  const place = placedIn(0, 0, 1);
  const under = HOTEL.storey - HOTEL.slab;
  const { hall } = HOTEL;
  return together([
    chandelier([2.9, 4.5, 0], 0.85, HOTEL.storey * 2 - HOTEL.slab - 4.5, 21),
    wallLamp([6.3, 2.3, -3.6], 5),
    wallLamp([6.3, 2.3, 3.6], 5),
    { lamps: [{ at: [2.2, 0.5, -3.75], power: 5 }] },
    { turned: [pillar(5.45, -2.7, under), pillar(5.45, 2.7, under), ...plant([1, 0, 1.9], 1.5), ...plant([1, 0, -1.9], 1.5), ...candle([4.75, 1.12, 3.4])] },
    { turned: [{ at: [4.6, 1.12, 2.95], paint: 'brass', outline: [[0.08, 0], [0.08, 0.02], [0.07, 0.05], [0.03, 0.08], [0.008, 0.1]] }] },
    { blocks: [
      place([4.3, 4.9], [0, 1.05], [2.5, 3.75], 'panels', 'shades'),
      place([4.22, 4.98], [1.05, 1.12], [2.42, 3.8], 'wood', 'soft'),
      place([4.5, 4.75], [1.12, 1.15], [3, 3.25], 'linen', 'soft'),
      place([5.1, 5.25], [1.35, 2.55], [3.05, hall], 'keys', 'soft'),
      place([1.5, 1.72], [0, 1.5], [-hall, -3.6], 'carved', 'shades'),
      place([2.7, 2.92], [0, 1.5], [-hall, -3.6], 'carved', 'shades'),
      place([1.38, 3.04], [1.5, 1.68], [-hall, -3.45], 'carved', 'shades'),
      place([1.62, 2.8], [1.68, 5.6], [-hall, -3.85], 'ashlar', 'soft'),
      place([1.72, 2.7], [0, 1.5], [-hall, -hall + 0.05], 'slate', 'soft'),
      place([1.3, 3.12], [0, 0.06], [-3.6, -3.1], 'slate', 'soft'),
      ...[1.95, 2.2, 2.42].map((ahead) => place(around(ahead, 0.13), [0.1, 0.23], [-hall + 0.1, -3.72], 'darkwood', 'soft')),
      place([1.85, 2.58], [0.22, 0.62], [-4.12, -4.04], 'fire', 'soft'),
      ...chair(place, 1.6, -2.4, -1),
      ...chair(place, 3, -2.4, 1),
      place([1.1, 4.4], [0, 0.012], [-1.5, 1.5], 'rug', 'soft'),
    ] },
  ]);
}

function diningThings({ low, high }: Cell): Furnished {
  const middle = (low[2] + high[2]) / 2;
  const place = placedIn(0, middle, 1);
  const seats = [1.9, 2.75, 4.55, 5.4];
  const tables = [-1.7, 1.7];
  return together([
    ...tables.map((aside) => chandelier([3.65, 2.15, middle + aside], 0.42, high[1] - 2.15, 8)),
    { blocks: tables.flatMap((aside) => [
      ...table(place, 3.65, aside, 4.4, 0.95),
      place([1.45, 5.85], [0.77, 0.776], around(aside, 0.4), 'rug', 'soft'),
      ...[-0.78, 0.78].flatMap((away) => [place([1.5, 5.8], [0.42, 0.47], around(aside + away, 0.32), 'wood', 'shades'), ...[1.7, 3.65, 5.6].map((ahead) => place(around(ahead, 0.07), [0, 0.42], around(aside + away, 0.26), 'darkwood', 'soft'))]),
    ]) },
    { blocks: shelf(place, [low[0] + 5.6, low[0] + 6.7], [-3.1, -2.8], 2) },
    { turned: tables.flatMap((aside) => seats.flatMap((ahead) => [-0.3, 0.3].flatMap((away): readonly Turned[] => [
      { at: [ahead, 0.776, middle + aside + away], paint: 'pottery', outline: [[0.06, 0], [0.1, 0.012], [0.125, 0.025], [0.09, 0.016], [0, 0.014]] },
      { at: [ahead + 0.2, 0.776, middle + aside + away], paint: 'brass', outline: [[0.035, 0], [0.01, 0.02], [0.01, 0.06], [0.04, 0.09], [0.035, 0.14]] },
    ]))) },
  ]);
}

function libraryThings({ low, high }: Cell): Furnished {
  const middle = (low[2] + high[2]) / 2;
  const place = placedIn(0, middle, 1);
  const far = high[2] - middle;
  return together([
    chandelier([3.9, 2.2, middle], 0.5, high[1] - 2.2, 11),
    { blocks: [
      ...[0.7, 2.8, 4.9].flatMap((ahead) => shelf(place, [ahead, ahead + 2], [far - 0.32, far - 0.01], 2.6)),
      ...[-2.9, -0.95, 1].flatMap((aside) => shelf(place, [high[0] - 0.32, high[0] - 0.01], [aside, aside + 1.85], 2.6)),
      ...table(place, 3.9, 0, 1.9, 1),
      ...chair(place, 2.7, 0, -1),
      ...chair(place, 5.1, 0, 1),
      place([2.1, 5.7], [0, 0.012], [-1.5, 1.5], 'rug', 'soft'),
      ...[[3.5, 0.2, 0.78], [3.52, 0.17, 0.82], [4.3, -0.25, 0.78]].map(([ahead, aside, up]) => place(around(ahead!, 0.3), [up!, up! + 0.045], around(aside!, 0.22), 'quilt', 'soft')),
    ] },
    { turned: [...candle([4, 0.77, middle + 0.3]), ...plant([low[0] + 0.4, 0, low[2] + 0.4], 1.3), { at: [4.6, 0.77, middle + 0.25], paint: 'brass', outline: [[0.09, 0], [0.02, 0.04], [0.02, 0.1], [0.1, 0.14], [0.14, 0.25], [0.1, 0.36], [0.02, 0.4]] }] },
  ]);
}

function stairThings({ high }: Cell): Furnished {
  return together([
    ...[1.9, 5.3, 8.7, 12.1].map((up) => lantern([10.2, up + 0.55, 0], (up === 12.1 ? high[1] - up : 0.9) - 0.55, 9)),
  ]);
}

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
