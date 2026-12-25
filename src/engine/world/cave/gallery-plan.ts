/** @central The plan of the white rooms: a square of cells under one flat ceiling, cut into a maze by thin straight walls, with a few cells thrown together into larger rooms. Long straight vistas run through it, so from many places the halls go on until they dissolve in their own light, and the vistas followed one after another lead to the far hall: long, high and empty, behind everything else, the last place there is. It has one opening, on the side that faces the cave. A wall side that is seen from inside a room can carry one work of art, and which sides do is decided here. Cell metres run x across and z away from the opening, from the middle of the opening. */
import { diceOf } from '../sanctuary-plan.ts';

type Dice = () => number;

export const GALLERY = {
  seed: 1905,
  side: 21,
  cell: 5,
  height: 4.2,
  wall: 0.36,
  hallReaches: 9,
  rooms: 20,
  roomCells: 2,
  loops: 0.1,
  works: 230,
  workCentre: 1.72,
  farHall: { cells: 3, long: 7, height: 7, workCentre: 2.3, workScale: 1.6 },
  workReach: 1.5,
} as const;

export type Vista = { readonly column: number; readonly rows: readonly [number, number] } | { readonly row: number; readonly columns: readonly [number, number] };

export interface GalleryWall {
  readonly fromX: number;
  readonly fromZ: number;
  readonly toX: number;
  readonly toZ: number;
}

export interface GallerySlot {
  readonly at: readonly [x: number, y: number, z: number];
  readonly facing: readonly [x: number, z: number];
  readonly piece: number;
  readonly scale: number;
}

export interface GalleryPlan {
  readonly eastShut: Uint8Array;
  readonly northShut: Uint8Array;
  readonly walls: readonly GalleryWall[];
  readonly slots: readonly GallerySlot[];
}

const { side: SIDE, cell: CELL } = GALLERY;
export const GALLERY_METRES = SIDE * CELL;
export const GALLERY_ROWS = SIDE + GALLERY.farHall.long;
export const GALLERY_DEEP = GALLERY_ROWS * CELL;
export const GALLERY_HALL = { width: (CELL - GALLERY.wall) / 2, height: GALLERY.height } as const;
export const GALLERY_LEFT = -GALLERY_METRES / 2;
const MIDDLE = Math.floor(SIDE / 2);
const EDGES = SIDE + 1;
const HALL_COLUMNS = [MIDDLE - (GALLERY.farHall.cells - 1) / 2, MIDDLE + (GALLERY.farHall.cells - 1) / 2] as const;

export const FAR_HALL = { from: GALLERY_METRES, to: GALLERY_DEEP, width: GALLERY.farHall.cells * CELL - GALLERY.wall, height: GALLERY.farHall.height } as const;

export const VISTAS: readonly Vista[] = [
  { column: MIDDLE, rows: [0, 6] },
  { row: 6, columns: [2, 18] },
  { column: 3, rows: [2, 18] },
  { column: 17, rows: [1, 19] },
  { row: 14, columns: [1, 19] },
  { column: MIDDLE, rows: [14, 20] },
];

export const isFarHall = (row: number): boolean => row >= SIDE;
export const isGalleryCell = (column: number, row: number): boolean =>
  row >= 0 && row < GALLERY_ROWS && (isFarHall(row) ? column >= HALL_COLUMNS[0] && column <= HALL_COLUMNS[1] : column >= 0 && column < SIDE);
export const ceilingOver = (z: number): number => (z > FAR_HALL.from ? FAR_HALL.height : GALLERY.height);

export const eastSlot = (column: number, row: number): number => row * EDGES + column;
export const northSlot = (column: number, row: number): number => row * SIDE + column;

function shuffled<T>(items: readonly T[], dice: Dice): T[] {
  return items.map((item) => ({ item, order: dice() })).sort((a, b) => a.order - b.order).map(({ item }) => item);
}

function carve(eastShut: Uint8Array, northShut: Uint8Array, dice: Dice): void {
  const seen = new Uint8Array(SIDE * SIDE);
  const trail: (readonly [number, number])[] = [[MIDDLE, 0]];
  seen[MIDDLE] = 1;
  while (trail.length > 0) {
    const [column, row] = trail.at(-1)!;
    const next = shuffled([[1, 0], [-1, 0], [0, 1], [0, -1]] as const, dice).find(([dx, dz]) => {
      const [x, z] = [column + dx, row + dz];
      return x >= 0 && z >= 0 && x < SIDE && z < SIDE && !seen[z * SIDE + x];
    });
    if (!next) {
      trail.pop();
      continue;
    }
    const [dx, dz] = next;
    if (dx !== 0) eastShut[eastSlot(column + Math.max(0, dx), row)] = 0;
    else northShut[northSlot(column, row + Math.max(0, dz))] = 0;
    seen[(row + dz) * SIDE + column + dx] = 1;
    trail.push([column + dx, row + dz]);
  }
}

function openRooms(eastShut: Uint8Array, northShut: Uint8Array, dice: Dice): void {
  const span = GALLERY.roomCells;
  for (let room = 0; room < GALLERY.rooms; room++) {
    const [left, near] = [Math.floor(dice() * (SIDE - span)), 1 + Math.floor(dice() * (SIDE - span - 1))];
    for (let along = 0; along < span; along++) {
      for (let across = 1; across < span; across++) {
        eastShut[eastSlot(left + across, near + along)] = 0;
        northShut[northSlot(left + along, near + across)] = 0;
      }
    }
  }
  for (let row = 0; row < SIDE; row++) {
    for (let column = 1; column < SIDE; column++) {
      if (dice() < GALLERY.loops) eastShut[eastSlot(column, row)] = 0;
      if (dice() < GALLERY.loops) northShut[northSlot(row, column)] = 0;
    }
  }
}

function openVistas(eastShut: Uint8Array, northShut: Uint8Array): void {
  for (const vista of VISTAS) {
    if ('column' in vista) for (let row = vista.rows[0] + 1; row <= vista.rows[1]; row++) northShut[northSlot(vista.column, row)] = 0;
    else for (let column = vista.columns[0] + 1; column <= vista.columns[1]; column++) eastShut[eastSlot(column, vista.row)] = 0;
  }
}

function openFarHall(eastShut: Uint8Array, northShut: Uint8Array): void {
  const [left, right] = HALL_COLUMNS;
  northShut[northSlot(MIDDLE, SIDE)] = 0;
  for (let row = SIDE; row < GALLERY_ROWS; row++) {
    for (let column = left + 1; column <= right; column++) eastShut[eastSlot(column, row)] = 0;
    if (row > SIDE) for (let column = left; column <= right; column++) northShut[northSlot(column, row)] = 0;
  }
}

function runsOf(length: number, isShut: (at: number) => boolean): (readonly [number, number])[] {
  const runs: (readonly [number, number])[] = [];
  let from = -1;
  for (let at = 0; at <= length; at++) {
    if (at < length && isShut(at)) from = from < 0 ? at : from;
    else if (from >= 0) {
      runs.push([from, at]);
      from = -1;
    }
  }
  return runs;
}

function wallsOf(eastShut: Uint8Array, northShut: Uint8Array): GalleryWall[] {
  const walls: GalleryWall[] = [];
  const isWall = (shut: number | undefined, isRoom: boolean): boolean => shut === 1 && isRoom;
  for (let edge = 0; edge < EDGES; edge++) {
    for (const [from, to] of runsOf(GALLERY_ROWS, (row) => isWall(eastShut[eastSlot(edge, row)], isGalleryCell(edge, row) || isGalleryCell(edge - 1, row)))) walls.push({ fromX: GALLERY_LEFT + edge * CELL, toX: GALLERY_LEFT + edge * CELL, fromZ: from * CELL, toZ: to * CELL });
  }
  for (let edge = 0; edge <= GALLERY_ROWS; edge++) {
    for (const [from, to] of runsOf(SIDE, (column) => isWall(northShut[northSlot(column, edge)], isGalleryCell(column, edge) || isGalleryCell(column, edge - 1)))) walls.push({ fromX: GALLERY_LEFT + from * CELL, toX: GALLERY_LEFT + to * CELL, fromZ: edge * CELL, toZ: edge * CELL });
  }
  return walls;
}

function slotsOn(eastShut: Uint8Array, northShut: Uint8Array, dice: Dice): GallerySlot[] {
  const sides: Omit<GallerySlot, 'piece'>[] = [];
  const proud = GALLERY.wall / 2;
  const { farHall } = GALLERY;
  for (let row = 0; row < GALLERY_ROWS; row++) {
    for (let column = 0; column < SIDE; column++) {
      if (!isGalleryCell(column, row) || (isFarHall(row) && (row - SIDE) % 2 === 0)) continue;
      const [x, z] = [GALLERY_LEFT + (column + 0.5) * CELL, (row + 0.5) * CELL];
      const y = isFarHall(row) ? farHall.workCentre : GALLERY.workCentre;
      const scale = isFarHall(row) ? farHall.workScale : 1;
      if (eastShut[eastSlot(column, row)]) sides.push({ at: [x - CELL / 2 + proud, y, z], facing: [1, 0], scale });
      if (eastShut[eastSlot(column + 1, row)]) sides.push({ at: [x + CELL / 2 - proud, y, z], facing: [-1, 0], scale });
      if (isFarHall(row)) continue;
      if (northShut[northSlot(column, row)]) sides.push({ at: [x, y, z - CELL / 2 + proud], facing: [0, 1], scale });
      if (northShut[northSlot(column, row + 1)]) sides.push({ at: [x, y, z + CELL / 2 - proud], facing: [0, -1], scale });
    }
  }
  const isGreeting = ({ at, facing }: Omit<GallerySlot, 'piece'>): boolean => at[2] < CELL * 1.5 && Math.abs(at[0]) < CELL && facing[1] <= 0;
  const isFar = ({ at }: Omit<GallerySlot, 'piece'>): boolean => at[2] > FAR_HALL.from;
  const rank = (side: Omit<GallerySlot, 'piece'>): number => (isGreeting(side) || isFar(side) ? 1 : 0);
  const spread = shuffled(sides, dice).sort((a, b) => rank(b) - rank(a));
  const chosen: Omit<GallerySlot, 'piece'>[] = [];
  for (const side of spread) {
    const isCrowded = chosen.some((other) => Math.hypot(other.at[0] - side.at[0], other.at[2] - side.at[2]) < CELL * 0.95 && other.facing[0] * side.facing[0] + other.facing[1] * side.facing[1] > -0.5);
    if (!isCrowded && chosen.length < GALLERY.works) chosen.push(side);
  }
  return chosen.sort((a, b) => a.at[2] - b.at[2]).map((side, piece) => ({ ...side, piece }));
}

export function planGallery(seed: number = GALLERY.seed): GalleryPlan {
  const dice = diceOf(seed, 1);
  const eastShut = new Uint8Array(EDGES * GALLERY_ROWS).fill(1);
  const northShut = new Uint8Array(SIDE * (GALLERY_ROWS + 1)).fill(1);
  carve(eastShut, northShut, dice);
  openRooms(eastShut, northShut, dice);
  openVistas(eastShut, northShut);
  openFarHall(eastShut, northShut);
  northShut[northSlot(MIDDLE, 0)] = 0;
  return { eastShut, northShut, walls: wallsOf(eastShut, northShut), slots: slotsOn(eastShut, northShut, dice) };
}

function isCornerSolid({ eastShut, northShut }: GalleryPlan, column: number, row: number): boolean {
  const west = column > 0 && northShut[northSlot(column - 1, row)] === 1;
  const east = column < SIDE && northShut[northSlot(column, row)] === 1;
  return west || east || (row > 0 && eastShut[eastSlot(column, row - 1)] === 1) || (row < GALLERY_ROWS && eastShut[eastSlot(column, row)] === 1);
}

export function galleryClearance(plan: GalleryPlan, x: number, z: number): number {
  const [acrossCells, awayCells] = [(x - GALLERY_LEFT) / CELL, z / CELL];
  if (z < 0) return CELL / 2 - GALLERY.wall / 2 - Math.abs(x);
  const [column, row] = [Math.floor(acrossCells), Math.floor(awayCells)];
  if (!isGalleryCell(column, row)) return -1;
  const [left, near] = [(acrossCells - column) * CELL, (awayCells - row) * CELL];
  const [right, far] = [CELL - left, CELL - near];
  const cornerAt = (east: number, north: number): number => (isCornerSolid(plan, column + east, row + north) ? Math.hypot(east ? right : left, north ? far : near) : Infinity);
  return Math.min(
    CELL,
    plan.eastShut[eastSlot(column, row)] ? left : Infinity,
    plan.eastShut[eastSlot(column + 1, row)] ? right : Infinity,
    plan.northShut[northSlot(column, row)] ? near : Infinity,
    plan.northShut[northSlot(column, row + 1)] ? far : Infinity,
    cornerAt(0, 0), cornerAt(1, 0), cornerAt(0, 1), cornerAt(1, 1),
  ) - GALLERY.wall / 2;
}
