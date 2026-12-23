/** @central The maze of a sanctuary: rings of halls around the heart, each cut into long rooms, with doors chosen so that every room can be reached from every gate. It is grown as a random spanning tree over the rooms, which prefers to run on along a hall before it turns inward, and then a few more doors are broken through so that there are loops. The way in from the north gate is always straight, because a door stands on that line through every ring. */
import { angleApart, FULL_TURN, turned } from './turns.ts';

export interface Hall {
  readonly inner: number;
  readonly outer: number;
  readonly middle: number;
  readonly sectors: number;
}

export interface CrossWall {
  readonly hall: number;
  readonly angle: number;
  readonly hasDoor: boolean;
}

export interface Maze {
  readonly halls: readonly Hall[];
  readonly doors: readonly (readonly number[])[];
  readonly crossings: readonly CrossWall[];
}

export interface MazeSize {
  readonly widthMetres: number;
  readonly doorHalfWidth: number;
}

export const MAZE = {
  roomMetres: 19,
  keepsAlong: 0.5,
  moreDoors: 0.12,
  moreCrossings: 0.35,
  flowsOn: 0.55,
  doorClear: 1.1,
} as const;

type Dice = () => number;

interface Way {
  readonly from: number;
  readonly to: number;
  readonly hall: number;
  readonly angle: number;
  readonly isAlong: boolean;
  readonly isStraight: boolean;
}

function hallsBetween(gates: number, heart: number, rampart: number, width: number): readonly Hall[] {
  const count = Math.max(1, Math.round((rampart - heart) / width));
  const wide = (rampart - heart) / count;
  return Array.from({ length: count }, (_, index) => {
    const inner = heart + index * wide;
    const middle = inner + wide / 2;
    return { inner, outer: inner + wide, middle, sectors: gates * Math.max(1, Math.round((FULL_TURN * middle) / (MAZE.roomMetres * gates))) };
  });
}

function joinedGroups(count: number): { readonly join: (a: number, b: number) => boolean } {
  const parent = Array.from({ length: count }, (_, index) => index);
  const rootOf = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root]!;
    parent[index] = root;
    return root;
  };
  return {
    join: (a, b) => {
      const [rootA, rootB] = [rootOf(a), rootOf(b)];
      parent[rootA] = rootB;
      return rootA !== rootB;
    },
  };
}

export function mazeOf(gates: readonly number[], heart: number, rampart: number, { widthMetres, doorHalfWidth }: MazeSize, dice: Dice): Maze {
  const north = gates[0]!;
  const halls = hallsBetween(gates.length, heart, rampart, widthMetres);
  const firsts = halls.map((_, index) => 1 + halls.slice(0, index).reduce((sum, { sectors }) => sum + sectors, 0));
  const roomAt = (hall: number, sector: number): number => firsts[hall]! + ((sector % halls[hall]!.sectors) + halls[hall]!.sectors) % halls[hall]!.sectors;
  const middleOf = (hall: number, sector: number): number => north + (sector / halls[hall]!.sectors) * FULL_TURN;
  const along = halls.flatMap(({ sectors }, hall) =>
    Array.from({ length: sectors }, (_, sector): Way => ({ from: roomAt(hall, sector), to: roomAt(hall, sector + 1), hall, angle: middleOf(hall, sector + 0.5), isAlong: true, isStraight: false })),
  );
  const outward = halls.slice(1).flatMap((next, hall) =>
    Array.from({ length: halls[hall]!.sectors }, (_, sector) => sector).flatMap((sector) =>
      Array.from({ length: next.sectors }, (_, beyond) => beyond).flatMap((beyond): readonly Way[] => {
        const [halfHere, halfThere] = [Math.PI / halls[hall]!.sectors, Math.PI / next.sectors];
        const here = middleOf(hall, sector);
        const there = here + angleApart(middleOf(hall + 1, beyond), here);
        const [low, high] = [Math.max(here - halfHere, there - halfThere), Math.min(here + halfHere, there + halfThere)];
        if ((high - low) * next.inner < 2 * (doorHalfWidth + MAZE.doorClear)) return [];
        return [{ from: roomAt(hall, sector), to: roomAt(hall + 1, beyond), hall, angle: (low + high) / 2, isAlong: false, isStraight: sector === 0 && beyond === 0 }];
      }),
    ),
  );
  const rooms = joinedGroups(1 + halls.reduce((sum, { sectors }) => sum + sectors, 0));
  gates.forEach((gate) => rooms.join(0, roomAt(0, Math.round((turned(gate - north) / FULL_TURN) * halls[0]!.sectors))));
  const ordered = [...along, ...outward]
    .map((way) => ({ way, turn: way.isStraight ? -1 : dice() * (way.isAlong ? MAZE.keepsAlong : 1) }))
    .sort((a, b) => a.turn - b.turn);
  const open = new Set(ordered.filter(({ way }) => rooms.join(way.from, way.to) || way.isStraight || dice() < (way.isAlong ? MAZE.moreCrossings : MAZE.moreDoors)).map(({ way }) => way));
  return {
    halls,
    doors: halls.map((_, hall) => outward.filter((way) => way.hall === hall && open.has(way)).map(({ angle }) => angle)),
    crossings: along.flatMap((way) => {
      const hasDoor = open.has(way);
      return hasDoor && dice() < MAZE.flowsOn ? [] : [{ hall: way.hall, angle: way.angle, hasDoor }];
    }),
  };
}
