/** @central The plan of the white rooms: a square of cells under one flat ceiling, cut into a maze by thin straight walls, with a few cells thrown together into larger rooms. It has one opening, on the side that faces the cave. A wall side that is seen from inside a room can carry one work of art, and which sides do is decided here. Cell metres run x across and z away from the opening, from the middle of the opening. */
import { diceOf } from '../sanctuary-plan.ts';

type Dice = () => number;

export const GALLERY = {
  seed: 1905,
  side: 11,
  cell: 5,
  height: 4.2,
  wall: 0.36,
  hallReaches: 9,
  rooms: 6,
  roomCells: 2,
  loops: 0.1,
  works: 40,
  workCentre: 1.72,
  workReach: 1.5,
} as const;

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
}

export interface GalleryPlan {
  readonly eastShut: Uint8Array;
  readonly northShut: Uint8Array;
  readonly walls: readonly GalleryWall[];
  readonly slots: readonly GallerySlot[];
}

const { side: SIDE, cell: CELL } = GALLERY;
export const GALLERY_METRES = SIDE * CELL;
export const GALLERY_HALL = { width: (CELL - GALLERY.wall) / 2, height: GALLERY.height } as const;
export const GALLERY_LEFT = -GALLERY_METRES / 2;
const MIDDLE = Math.floor(SIDE / 2);
const EDGES = SIDE + 1;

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
  for (let edge = 0; edge < EDGES; edge++) {
    for (const [from, to] of runsOf(SIDE, (row) => eastShut[eastSlot(edge, row)] === 1)) walls.push({ fromX: GALLERY_LEFT + edge * CELL, toX: GALLERY_LEFT + edge * CELL, fromZ: from * CELL, toZ: to * CELL });
    for (const [from, to] of runsOf(SIDE, (column) => northShut[northSlot(column, edge)] === 1)) walls.push({ fromX: GALLERY_LEFT + from * CELL, toX: GALLERY_LEFT + to * CELL, fromZ: edge * CELL, toZ: edge * CELL });
  }
  return walls;
}

function slotsOn(eastShut: Uint8Array, northShut: Uint8Array, dice: Dice): GallerySlot[] {
  const sides: Omit<GallerySlot, 'piece'>[] = [];
  const proud = GALLERY.wall / 2;
  for (let row = 0; row < SIDE; row++) {
    for (let column = 0; column < SIDE; column++) {
      const [x, z] = [GALLERY_LEFT + (column + 0.5) * CELL, (row + 0.5) * CELL];
      const y = GALLERY.workCentre;
      if (eastShut[eastSlot(column, row)]) sides.push({ at: [x - CELL / 2 + proud, y, z], facing: [1, 0] });
      if (eastShut[eastSlot(column + 1, row)]) sides.push({ at: [x + CELL / 2 - proud, y, z], facing: [-1, 0] });
      if (northShut[northSlot(column, row)]) sides.push({ at: [x, y, z - CELL / 2 + proud], facing: [0, 1] });
      if (northShut[northSlot(column, row + 1)]) sides.push({ at: [x, y, z + CELL / 2 - proud], facing: [0, -1] });
    }
  }
  const isGreeting = ({ at, facing }: Omit<GallerySlot, 'piece'>): boolean => at[2] < CELL * 1.5 && Math.abs(at[0]) < CELL && facing[1] <= 0;
  const spread = shuffled(sides, dice).sort((a, b) => Number(isGreeting(b)) - Number(isGreeting(a)));
  const chosen: Omit<GallerySlot, 'piece'>[] = [];
  for (const side of spread) {
    const isCrowded = chosen.some((other) => Math.hypot(other.at[0] - side.at[0], other.at[2] - side.at[2]) < CELL * 0.95 && other.facing[0] * side.facing[0] + other.facing[1] * side.facing[1] > -0.5);
    if (!isCrowded && chosen.length < GALLERY.works) chosen.push(side);
  }
  return chosen.sort((a, b) => a.at[2] - b.at[2]).map((side, piece) => ({ ...side, piece }));
}

export function planGallery(seed: number = GALLERY.seed): GalleryPlan {
  const dice = diceOf(seed, 1);
  const eastShut = new Uint8Array(EDGES * SIDE).fill(1);
  const northShut = new Uint8Array(EDGES * SIDE).fill(1);
  carve(eastShut, northShut, dice);
  openRooms(eastShut, northShut, dice);
  northShut[northSlot(MIDDLE, 0)] = 0;
  return { eastShut, northShut, walls: wallsOf(eastShut, northShut), slots: slotsOn(eastShut, northShut, dice) };
}

function sideClearance(along: number, across: number, isShut: boolean): number {
  const wall = GALLERY.wall / 2;
  if (isShut) return along - wall;
  return Math.hypot(Math.max(0, along), Math.max(0, across)) - wall;
}

export function galleryClearance(plan: GalleryPlan, x: number, z: number): number {
  const [acrossCells, awayCells] = [(x - GALLERY_LEFT) / CELL, z / CELL];
  if (z < 0) return Math.min(CELL / 2 - GALLERY.wall / 2 - Math.abs(x), Infinity);
  const [column, row] = [Math.floor(acrossCells), Math.floor(awayCells)];
  if (column < 0 || row < 0 || column >= SIDE || row >= SIDE) return -1;
  const [left, near] = [(acrossCells - column) * CELL, (awayCells - row) * CELL];
  const [right, far] = [CELL - left, CELL - near];
  return Math.min(
    sideClearance(left, Math.min(near, far), plan.eastShut[eastSlot(column, row)] === 1),
    sideClearance(right, Math.min(near, far), plan.eastShut[eastSlot(column + 1, row)] === 1),
    sideClearance(near, Math.min(left, right), plan.northShut[northSlot(column, row)] === 1),
    sideClearance(far, Math.min(left, right), plan.northShut[northSlot(column, row + 1)] === 1),
  );
}
