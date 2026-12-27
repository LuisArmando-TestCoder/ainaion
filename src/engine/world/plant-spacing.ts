/** @central Keeps plants out of each other, of whatever kind and on whatever planet. A plant claims the room of its `stem`, which nothing may enter, and the `spread` of its leaves between two heights over the ground; two spreads may only cross where one is above the other, so flowers grow beneath a crown but never through a trunk. Hand over spots as seen from above: on the flat with one height for all, on a round planet with one distance to its middle, or a steep slope would make neighbours look far apart. Sow the largest first, for whoever comes first keeps the room. */
import type { Vec3 } from '../math/vec3.ts';

export interface PlantRoom {
  readonly stem: number;
  readonly spread: number;
  readonly from: number;
  readonly to: number;
}

export interface Planted<Room extends PlantRoom = PlantRoom> {
  readonly spot: Vec3;
  readonly room: Room;
}

export interface Spacing<Room extends PlantRoom = PlantRoom> {
  readonly isFree: (spot: Vec3, room: Room) => boolean;
  readonly claims: (spot: Vec3, room: Room) => boolean;
  readonly around: (spot: Vec3, within: number) => readonly Planted<Room>[];
  readonly count: () => number;
}

export interface Apart<Room extends PlantRoom> {
  readonly between: (a: Room, b: Room) => number;
  readonly widestGap: number;
}

interface Storey<Room extends PlantRoom> {
  readonly cell: number;
  readonly squares: Map<string, Planted<Room>[]>;
}

const SMALLEST_CELL = 0.25;

export const roomGrown = ({ stem, spread, from, to }: PlantRoom, tall: number, wide = tall): PlantRoom => ({ stem: stem * wide, spread: spread * wide, from: from * tall, to: to * tall });

export const roomReach = ({ stem, spread }: PlantRoom): number => Math.max(stem, spread);

const cellFor = (reach: number): number => SMALLEST_CELL * 2 ** Math.max(0, Math.ceil(Math.log2(Math.max(reach, SMALLEST_CELL) / SMALLEST_CELL)));

export const apartBy = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function roomBetween(a: PlantRoom, b: PlantRoom): number {
  const isLevel = a.from < b.to && b.from < a.to;
  const pierces = (stem: PlantRoom, leaves: PlantRoom): number => stem.stem + (leaves.from < stem.to ? leaves.spread : leaves.stem);
  return Math.max(pierces(a, b), pierces(b, a), isLevel ? a.spread + b.spread : 0);
}

export function createSpacing<Room extends PlantRoom = PlantRoom>({ between, widestGap }: Apart<Room> = { between: roomBetween, widestGap: 0 }): Spacing<Room> {
  const storeys = new Map<number, Storey<Room>>();
  let planted = 0;

  const squareOf = (spot: Vec3, cell: number): Vec3 => [Math.floor(spot[0] / cell), Math.floor(spot[1] / cell), Math.floor(spot[2] / cell)];

  function* nearby({ cell, squares }: Storey<Room>, spot: Vec3, within: number): Generator<Planted<Room>> {
    const [low, high] = [-within, within].map((by) => squareOf([spot[0] + by, spot[1] + by, spot[2] + by], cell)) as [Vec3, Vec3];
    const around = (high[0] - low[0] + 1) * (high[1] - low[1] + 1) * (high[2] - low[2] + 1);
    if (around > squares.size) {
      for (const square of squares.values()) yield* square;
      return;
    }
    for (let i = low[0]; i <= high[0]; i++) for (let j = low[1]; j <= high[1]; j++) for (let k = low[2]; k <= high[2]; k++) yield* squares.get(`${i},${j},${k}`) ?? [];
  }

  const isFree: Spacing<Room>['isFree'] = (spot, room) => {
    for (const storey of storeys.values()) {
      for (const other of nearby(storey, spot, roomReach(room) + storey.cell + widestGap)) if (apartBy(spot, other.spot) < between(room, other.room)) return false;
    }
    return true;
  };

  return {
    isFree,
    claims: (spot, room) => {
      if (!isFree(spot, room)) return false;
      const cell = cellFor(roomReach(room));
      const storey = storeys.get(cell) ?? { cell, squares: new Map<string, Planted<Room>[]>() };
      storeys.set(cell, storey);
      const key = squareOf(spot, cell).join();
      const square = storey.squares.get(key);
      if (square) square.push({ spot, room });
      else storey.squares.set(key, [{ spot, room }]);
      planted += 1;
      return true;
    },
    around: (spot, within) => [...storeys.values()].flatMap((storey) => [...nearby(storey, spot, within)].filter((other) => apartBy(spot, other.spot) <= within)),
    count: () => planted,
  };
}
