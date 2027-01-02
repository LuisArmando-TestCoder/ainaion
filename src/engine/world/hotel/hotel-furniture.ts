/** @central What stands and hangs in every cell of a hotel, and what the cell wears. The hall and the guest rooms take theirs from the style of their hotel in hotel-styles.ts, and a hallway furnishes itself: it is dyed in the colours of its storey, lights its length evenly, and sets pictures, vases and plants wherever its walls are free of doors. A piece belongs to one cell and is only ever made, drawn or lit with it. */
import { type Block, type Burrow, type Cell, doMeet, middleOf } from '../burrow/index.ts';
import { settled } from './hotel-laid.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { Wear } from './hotel-paints.ts';
import { type Furnished, lantern, plant, roomIn, standing, together, vase } from './hotel-pieces.ts';
import type { HotelPlan } from './hotel-plan.ts';
import { HOTEL_STYLES } from './hotel-styles.ts';

export const MOST_LAMPS = 4;
export const MOST_SHADES = 12;

export const HOTEL_LIGHTS = { hallway: 4.4, every: 4.2, stairs: 8 } as const;
export const HOTEL_DRESSING = { every: 2.6, doorsClear: 1, picture: { wide: 1, up: [1.15, 1.95] }, vase: 0.7, plant: 1.3 } as const;

export function wearOf(plan: HotelPlan, cell: Cell): Wear {
  const { hall, rooms, storeys, passages } = HOTEL_STYLES[plan.name];
  if (cell.kind === 'hall') return hall.wear;
  if (cell.kind === 'room') return rooms.find(({ name }) => name === cell.name)!.wear;
  const lowest = Math.min(...plan.cells.map(({ level }) => level));
  const base: Wear = { ...passages, ...storeys[(cell.level - lowest) % storeys.length]! };
  return cell.kind === 'stairs' ? { ...base, floor: 'marble', wall: 'marble' } : base;
}

const isFree = ({ doorways }: Burrow, cell: Cell, block: Block): boolean => doorways.every((doorway) => {
  if (doorway.from !== cell.name && doorway.to !== cell.name) return true;
  const clear = HOTEL_DRESSING.doorsClear;
  const [ahead, aside] = doorway.through === 0 ? [clear, 0.15] : [0.15, clear];
  return !doMeet(block, { low: [doorway.low[0] - ahead, doorway.low[1], doorway.low[2] - aside], high: [doorway.high[0] + ahead, doorway.high[1] + 0.3, doorway.high[2] + aside] });
});
const areFree = (burrow: Burrow, cell: Cell, { stands }: Furnished): boolean => stands.every((stand) => isFree(burrow, cell, stand));

function hallwayThings(burrow: Burrow, cell: Cell): Furnished {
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
    const [from, to] = picture.up;
    const [one, other] = [at(along - picture.wide / 2, from, wall), at(along + picture.wide / 2, to, wall - side * 0.01)];
    const [least, furthest] = [Math.min, Math.max].map((pick) => [0, 1, 2].map((axis) => pick(one[axis]!, other[axis]!)) as unknown as HotelSpot) as [HotelSpot, HotelSpot];
    return standing('picture', { blocks: [{ low: least, high: furthest, paint: 'picture', framed: 'gilt', isSoft: true }] });
  };
  const pictures = spread(every, 8).flatMap((along) => ([-1, 1] as const).map((side) => hung(along, side)));
  const corners = [low[runs] + 0.35, high[runs] - 0.35].flatMap((along) => [low[across] + 0.32, high[across] - 0.32].map((beside) => ({ along, beside })));
  const kept = corners.map(({ along, beside }, nth) => (Math.floor(dice * 16 + nth) % 3 === 0 ? plant(at(along, 0, beside), tall) : vase(at(along, 0, beside), pot, nth % 2 === 0 ? 'marble' : 'pottery'))).filter((each) => areFree(burrow, cell, each));
  return together([...lamps, ...pictures.filter((each) => areFree(burrow, cell, each) && !kept.some(({ stands }) => stands.some((stand) => doMeet(stand, each.stands[0]!)))), ...kept.slice(0, 2)]);
}

const stairThings = ({ low, high }: Cell): Furnished => together([0.32, 0.72].map((share) => {
  const up = low[1] + share * (high[1] - low[1]) + 0.9;
  return lantern([low[0] + 0.65 + (share > 0.5 ? 0 : 4.8), up, middleOf({ low, high }, 2)], Math.min(0.9, high[1] - up), HOTEL_LIGHTS.stairs);
}));

function furnished(plan: HotelPlan, cell: Cell): Furnished {
  const { hall, rooms } = HOTEL_STYLES[plan.name];
  switch (cell.kind) {
    case 'hall': return together(hall.furnish(roomIn(cell)));
    case 'hallway': return hallwayThings(plan, cell);
    case 'stairs': return stairThings(cell);
    case 'room': return together(rooms.find(({ name }) => name === cell.name)!.furnish(roomIn(cell)));
  }
}

const sizeOf = ({ low, high }: Block): number => (high[0] - low[0]) * (high[1] - low[1]) * (high[2] - low[2]);

function largestShade(room: Furnished): Furnished {
  const shading = room.blocks.filter(({ shades }) => shades);
  if (shading.length <= MOST_SHADES) return room;
  const kept = new Set(shading.sort((one, other) => sizeOf(other) - sizeOf(one)).slice(0, MOST_SHADES));
  return { ...room, blocks: room.blocks.map((each) => (each.shades && !kept.has(each) ? { ...each, shades: false } : each)) };
}

export const furnitureOf = (plan: HotelPlan): ReadonlyMap<string, Furnished> => new Map(plan.cells.map((cell) => [cell.name, settled(largestShade(furnished(plan, cell)))]));
