/** @central The rooms of the hotel as boxes of air, and the openings that join them. Whoever asks what can be seen, walked or lit asks this list: a room is a cell, a hole in a wall is a doorway between two cells, and the world outside is a cell without walls. Only a doorway with a door can be shut. */
import { type Block, block, ceilingOf, floorOf, HOTEL } from './hotel-measures.ts';

export type CellKind = 'hall' | 'dining' | 'library' | 'stairs' | 'corridor' | 'room';
export const OUTSIDE = 'outside';

export interface Cell extends Block {
  readonly name: string;
  readonly kind: CellKind;
  readonly storey: number;
  readonly dice: number;
}

export interface Doorway extends Block {
  readonly from: string;
  readonly to: string;
  readonly through: 0 | 2;
  readonly closes: 'door' | 'glass' | 'never';
  readonly rise: number;
}

const { room, corridor, stairs, half, hall, wall, front, stairsHalf, storeys, door, gate, arch, window: pane } = HOTEL;
const TOP = storeys - 1;
const WINDOW = { half: 0.42 * pane.size, tall: 1.25 * pane.size } as const;
const diceFor = (nth: number): number => (nth * 0.618034 + 0.137) % 1;

const roomsBetween = (storey: number, from: number, to: number, count: number, first: number): readonly Cell[] => {
  const wide = (to - from - (count - 1) * wall) / count;
  return Array.from({ length: count }, (_, nth): Cell => {
    const left = from + nth * (wide + wall);
    return { name: `room ${storey}${first + nth}`, kind: 'room', storey, dice: diceFor(storey * 10 + first + nth), ...block(room, [floorOf(storey), ceilingOf(storey)], [left, left + wide]) };
  });
};

const beside = hall + wall;
const corridorOn = (name: string, storey: number, from: number, to: number): Cell => ({ name, kind: 'corridor', storey, dice: diceFor(storey), ...block(corridor, [floorOf(storey), ceilingOf(storey)], [from, to]) });
const WHOLE_FLOORS = Array.from({ length: TOP - 1 }, (_, nth) => nth + 2);

export const HOTEL_CELLS: readonly Cell[] = [
  { name: 'hall', kind: 'hall', storey: 0, dice: 0.5, ...block([front, corridor[1]], [0, ceilingOf(1)], [-hall, hall]) },
  { name: 'dining', kind: 'dining', storey: 0, dice: 0.3, ...block([front, corridor[1]], [0, ceilingOf(0)], [-half, -beside]) },
  { name: 'library', kind: 'library', storey: 0, dice: 0.7, ...block([front, corridor[1]], [0, ceilingOf(0)], [beside, half]) },
  { name: 'stairs', kind: 'stairs', storey: 0, dice: 0.1, ...block(stairs, [0, ceilingOf(TOP)], [-stairsHalf, stairsHalf]) },
  corridorOn('corridor 1 left', 1, -half, -beside),
  corridorOn('corridor 1 right', 1, beside, half),
  ...roomsBetween(1, -half, -beside, 2, 1),
  ...roomsBetween(1, beside, half, 2, 3),
  ...WHOLE_FLOORS.flatMap((storey) => [corridorOn(`corridor ${storey}`, storey, -half, half), ...roomsBetween(storey, -half, half, 6, 1)]),
];

export const cellNamed = (name: string): Cell => HOTEL_CELLS.find((cell) => cell.name === name)!;
const middleOf = ({ low, high }: Block): number => (low[2] + high[2]) / 2;

interface Hole {
  readonly half: number;
  readonly tall: number;
  readonly rise: number;
}

const acrossAhead = (from: string, to: string, [near, far]: readonly [number, number], floor: number, aside: number, hole: Hole, closes: Doorway['closes']): Doorway => ({ from, to, through: 0, closes, rise: hole.rise, ...block([near, far], [floor, floor + hole.tall], [aside - hole.half, aside + hole.half]) });
const acrossAside = (from: string, to: string, [near, far]: readonly [number, number], floor: number, ahead: number, hole: Hole, closes: Doorway['closes']): Doorway => ({ from, to, through: 2, closes, rise: hole.rise, ...block([ahead - hole.half, ahead + hole.half], [floor, floor + hole.tall], [near, far]) });
const windowAt = (cell: string, floor: number, aside: number): Doorway => acrossAhead(OUTSIDE, cell, [0, front], floor + pane.sill, aside, { ...WINDOW, rise: WINDOW.half }, 'glass');

const corridorOf = ({ storey, low }: Cell): string => (storey > 1 ? `corridor ${storey}` : `corridor 1 ${low[2] < 0 ? 'left' : 'right'}`);
const ofRooms = HOTEL_CELLS.filter(({ kind }) => kind === 'room');
const intoStairs = [corridor[1], stairs[0]] as const;
const galleryMiddle = (corridor[0] + corridor[1]) / 2;

export const HOTEL_DOORWAYS: readonly Doorway[] = [
  acrossAhead(OUTSIDE, 'hall', [0, front], 0, 0, gate, 'door'),
  acrossAhead('hall', 'stairs', intoStairs, 0, 0, arch, 'never'),
  acrossAhead('hall', 'stairs', intoStairs, floorOf(1), 0, arch, 'never'),
  ...WHOLE_FLOORS.map((storey) => acrossAhead(`corridor ${storey}`, 'stairs', intoStairs, floorOf(storey), 0, arch, 'never')),
  acrossAside('dining', 'hall', [-beside, -hall], 0, 3.2, door, 'door'),
  acrossAside('hall', 'library', [hall, beside], 0, 3.2, door, 'door'),
  acrossAside('corridor 1 left', 'hall', [-beside, -hall], floorOf(1), galleryMiddle, { half: 0.8, tall: 2.6, rise: 0.8 }, 'never'),
  acrossAside('hall', 'corridor 1 right', [hall, beside], floorOf(1), galleryMiddle, { half: 0.8, tall: 2.6, rise: 0.8 }, 'never'),
  ...ofRooms.map((own) => acrossAhead(own.name, corridorOf(own), [room[1], corridor[0]], own.low[1], middleOf(own), door, 'door')),
  ...ofRooms.map((own) => windowAt(own.name, own.low[1], middleOf(own))),
  ...[-2.9, 2.9].map((aside) => windowAt('hall', 0, aside)),
  ...[-2.9, 0, 2.9].map((aside) => windowAt('hall', floorOf(1), aside)),
  ...['dining', 'library'].flatMap((name) => [-1.6, 1.6].map((away) => windowAt(name, 0, middleOf(cellNamed(name)) + away))),
];

export const HOTEL_WINDOWS: readonly Doorway[] = HOTEL_DOORWAYS.filter(({ closes }) => closes === 'glass');
