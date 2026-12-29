/** @central What stands and hangs in every cell of the hotel, and what the cell wears. Guest rooms take theirs from hotel-themes.ts. The hall is written here, and a hallway furnishes itself: it is dyed in the colours of its storey, lights its length evenly, and sets pictures, vases and plants wherever its walls are free of doors. A piece belongs to one cell and is only ever made, drawn or lit with it. */
import { around, type Block, type Cell, doMeet, middleOf } from '../burrow/index.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { Colour, Wear } from './hotel-paints.ts';
import { candle, carpetOf, chandelier, couch, type Furnished, hearth, lantern, pillar, plant, type Room, roomIn, standing, together, vase } from './hotel-pieces.ts';
import { HOTEL_CELLS, HOTEL_DOORWAYS } from './hotel-plan.ts';
import { HOTEL_THEMES } from './hotel-themes.ts';

export const MOST_LAMPS = 4;
export const MOST_SHADES = 12;

export const HOTEL_LIGHTS = { hallway: 4.4, every: 4.2, hall: 24, sconce: 5, hearth: 6, stairs: 8 } as const;
export const HOTEL_DRESSING = { every: 2.6, doorsClear: 1, picture: { wide: 1, up: [1.15, 1.95] }, vase: 0.7, plant: 1.3 } as const;

const STOREYS: readonly { readonly silk: Colour; readonly cloth: Colour; readonly pattern: Wear['pattern'] }[] = [
  { silk: [0.05, 0.1, 0.2], cloth: [0.06, 0.12, 0.3], pattern: 'waves' },
  { silk: [0.24, 0.045, 0.045], cloth: [0.36, 0.05, 0.045], pattern: 'lozenges' },
  { silk: [0.06, 0.15, 0.09], cloth: [0.07, 0.24, 0.12], pattern: 'flowers' },
  { silk: [0.34, 0.24, 0.09], cloth: [0.4, 0.22, 0.05], pattern: 'stripes' },
  { silk: [0.15, 0.06, 0.2], cloth: [0.22, 0.07, 0.3], pattern: 'moons' },
];
const LAMP: Colour = [1, 0.66, 0.37];
const lowest = Math.min(...HOTEL_CELLS.map(({ level }) => level));
const storeyWear = ({ level }: Cell): (typeof STOREYS)[number] => STOREYS[(level - lowest) % STOREYS.length]!;
const HALL_WEAR: Wear = { floor: 'marble', wall: 'panels', ceiling: 'coffers', silk: [0.22, 0.05, 0.05], pattern: 'lozenges', cloth: [0.38, 0.045, 0.05], wood: [0.95, 0.72, 0.5], stone: [0.5, 0.42, 0.33], lamp: LAMP };

export function wearOf(cell: Cell): Wear {
  if (cell.kind === 'hall') return HALL_WEAR;
  const theme = HOTEL_THEMES.find(({ name }) => name === cell.name);
  if (theme) return theme.wear;
  const base: Wear = { floor: 'runner', wall: 'panels', ceiling: 'coffers', wood: [0.9, 0.7, 0.5], stone: [0.42, 0.36, 0.29], lamp: LAMP, ...storeyWear(cell) };
  return cell.kind === 'stairs' ? { ...base, floor: 'marble', wall: 'marble' } : base;
}

const isFree = (cell: Cell, block: Block): boolean => HOTEL_DOORWAYS.every((doorway) => {
  if (doorway.from !== cell.name && doorway.to !== cell.name) return true;
  const clear = HOTEL_DRESSING.doorsClear;
  const [ahead, aside] = doorway.through === 0 ? [clear, 0.15] : [0.15, clear];
  return !doMeet(block, { low: [doorway.low[0] - ahead, doorway.low[1], doorway.low[2] - aside], high: [doorway.high[0] + ahead, doorway.high[1] + 0.3, doorway.high[2] + aside] });
});
const areFree = (cell: Cell, { stands }: Furnished): boolean => stands.every((stand) => isFree(cell, stand));

function hallwayThings(cell: Cell): Furnished {
  const { low, high, dice } = cell;
  const { every, picture, vase: pot, plant: tall } = HOTEL_DRESSING;
  const runs = high[2] - low[2] > high[0] - low[0] ? 2 : 0;
  const across = runs === 2 ? 0 : 2;
  const long = high[runs] - low[runs];
  const at = (along: number, up: number, beside: number): HotelSpot => (runs === 2 ? [beside, low[1] + up, along] : [along, low[1] + up, beside]);
  const spread = (gap: number, most: number): readonly number[] => {
    const count = Math.max(1, Math.min(most, Math.round(long / gap)));
    return Array.from({ length: count }, (_, nth) => low[runs] + ((nth + 0.5) * long) / count);
  };
  const lamps = spread(HOTEL_LIGHTS.every, MOST_LAMPS).map((along) => lantern(at(along, 2.3, middleOf(cell, across)), high[1] - low[1] - 2.3, HOTEL_LIGHTS.hallway));
  const hung = (along: number, side: -1 | 1): Furnished => {
    const wall = side < 0 ? low[across] : high[across];
    const slab = (wide: number, up: readonly [number, number], from: number, to: number, paint: 'gilt' | 'picture'): Furnished['blocks'][number] => {
      const [one, other] = [at(along - wide / 2, up[0], wall - side * from), at(along + wide / 2, up[1], wall - side * to)];
      return { low: [0, 1, 2].map((axis) => Math.min(one[axis]!, other[axis]!)) as unknown as HotelSpot, high: [0, 1, 2].map((axis) => Math.max(one[axis]!, other[axis]!)) as unknown as HotelSpot, paint, isSoft: true };
    };
    const [from, to] = picture.up;
    return standing('picture', { blocks: [slab(picture.wide, [from, to], 0, 0.03, 'gilt'), slab(picture.wide - 0.14, [from + 0.07, to - 0.07], 0.02, 0.04, 'picture')] });
  };
  const pictures = spread(every, 8).flatMap((along) => ([-1, 1] as const).map((side) => hung(along, side)));
  const corners = [low[runs] + 0.35, high[runs] - 0.35].flatMap((along) => [low[across] + 0.32, high[across] - 0.32].map((beside) => ({ along, beside })));
  const kept = corners.map(({ along, beside }, nth) => (Math.floor(dice * 16 + nth) % 3 === 0 ? plant(at(along, 0, beside), tall) : vase(at(along, 0, beside), pot, nth % 2 === 0 ? 'marble' : 'pottery'))).filter((each) => areFree(cell, each));
  return together([...lamps, ...pictures.filter((each) => areFree(cell, each) && !kept.some(({ stands }) => stands.some((stand) => doMeet(stand, each.stands[0]!)))), ...kept.slice(0, 2)]);
}

function hallThings(room: Room): Furnished {
  const { place, spot, deep, half, tall } = room;
  return together([
    chandelier(spot(4, 4.6, 0), 1.1, tall - 4.6, HOTEL_LIGHTS.hall),
    ...[-1, 1].flatMap((side) => [1.6, 6.6].map((ahead) => pillar(spot(ahead, 0, side * (half - 0.5)), tall, 'marble'))),
    ...[-1, 1].map((side) => lantern(spot(deep - 0.7, 2.4, side * 2.6), 0.2, HOTEL_LIGHTS.sconce)),
    standing('reception', { blocks: [place([5, 7.4], [0, 1.05], [half - 1.75, half - 1.15], 'panels', 'shades'), place([4.92, 7.48], [1.05, 1.12], [half - 1.83, half - 1.09], 'marble', 'soft')] }),
    standing('guest book', { blocks: [place(around(6.1, 0.4), [1.12, 1.15], around(half - 1.45, 0.3), 'linen', 'soft')] }),
    candle(spot(5.4, 1.12, half - 1.4)),
    standing('bell', { turned: [{ at: spot(6.8, 1.12, half - 1.5), paint: 'brass', outline: [[0.08, 0], [0.08, 0.02], [0.07, 0.05], [0.03, 0.08], [0.008, 0.1]] }] }),
    standing('key wall', { blocks: [place([5.05, 6.05], [1.3, 2.6], [half - 0.06, half], 'keys', 'soft')] }),
    hearth(room, 4.1, -half, HOTEL_LIGHTS.hearth, 'marble'),
    couch(place, 2.7, -half + 2, 1.5, -1),
    couch(place, 5.5, -half + 2, 1.5, 1),
    ...[-1, 1].map((side) => plant(spot(0.5, 0, side * 2.4), 1.5)),
    { blocks: [carpetOf(place, [0.4, deep - 0.3], [-1, 1])] },
  ]);
}

const stairThings = ({ low, high }: Cell): Furnished => together([0.32, 0.72].map((share) => {
  const up = low[1] + share * (high[1] - low[1]) + 0.9;
  return lantern([low[0] + 0.65 + (share > 0.5 ? 0 : 4.8), up, middleOf({ low, high }, 2)], Math.min(0.9, high[1] - up), HOTEL_LIGHTS.stairs);
}));

function furnished(cell: Cell): Furnished {
  switch (cell.kind) {
    case 'hall': return hallThings(roomIn(cell));
    case 'hallway': return hallwayThings(cell);
    case 'stairs': return stairThings(cell);
    case 'room': return together(HOTEL_THEMES.find(({ name }) => name === cell.name)!.furnish(roomIn(cell)));
  }
}

export const HOTEL_FURNITURE: ReadonlyMap<string, Furnished> = new Map(HOTEL_CELLS.map((cell) => [cell.name, furnished(cell)]));

export const shadesOf = (cell: Cell): readonly Block[] => HOTEL_FURNITURE.get(cell.name)!.blocks.filter(({ shades }) => shades).slice(0, MOST_SHADES);
