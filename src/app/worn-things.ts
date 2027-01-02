/** @central Everything the being has with it, as a picture between two steps shows it: the book, the staff glider and the hoverboard, and the rods that cast their shade. Each step is noted with the pelvis of the body that is drawn, and where each thing stands follows from that pelvis by the one rule in engine/physics/on-its-carrier.ts. Turns and numbers go evenly from one step to the next; a number that leaps, as a sheet that is turned, is shown as it is now. Nobody else in the app asks a carried thing for its row. */
import { mix, type Quaternion, type Vec3 } from '../engine/math/index.ts';
import { carriedTurning, type Carriers, type GliderRod, shownAt, type Simulation, type Standing, standingBeyond, standingFrom } from '../engine/physics/index.ts';
import { BOARD_ROW, BOARD_ROW_FLOATS, GLIDER_ROW, GLIDER_ROW_FLOATS, HELD_BOOK_ROW, type Passage } from '../engine/world/index.ts';
import type { WornBody } from './worn-body.ts';

export const WORN_THINGS = { numberLeaps: 2 } as const;

const { floats, sheet, flying, edge, firstChapters, lastChapters, bound, shown: isShown } = HELD_BOOK_ROW;
const ROWS = {
  book: { floats, turn: HELD_BOOK_ROW.turn, at: HELD_BOOK_ROW.at, sameWhile: { named: [sheet, flying, edge, firstChapters, lastChapters, bound, isShown], from: sheet } },
  staff: { floats: GLIDER_ROW_FLOATS, turn: GLIDER_ROW.turn, at: GLIDER_ROW.at, sameWhile: undefined },
  board: { floats: BOARD_ROW_FLOATS, turn: BOARD_ROW.turn, at: BOARD_ROW.at, sameWhile: undefined },
} as const;

type ThingName = keyof typeof ROWS;

interface RodNoted {
  readonly radius: number;
  readonly from: Standing;
  readonly to: Standing;
}

interface ThingNoted {
  readonly row: Float32Array;
  readonly stands: Standing;
  readonly rods: readonly RodNoted[];
}

export interface ThingsNoted {
  readonly pelvis: Vec3;
  readonly things: Readonly<Record<ThingName, ThingNoted>>;
}

export interface ThingsShown {
  readonly rows: Readonly<Record<ThingName, Float32Array>>;
  readonly rods: readonly GliderRod[];
}

const THINGS = Object.keys(ROWS) as ThingName[];
const ofEach = <Made>(make: (name: ThingName) => Made): Record<ThingName, Made> => Object.fromEntries(THINGS.map((name) => [name, make(name)])) as Record<ThingName, Made>;
const placeIn = (row: Float32Array, at: number): Vec3 => [row[at]!, row[at + 1]!, row[at + 2]!];
const turnIn = (row: Float32Array, at: number): Quaternion => [row[at]!, row[at + 1]!, row[at + 2]!, row[at + 3]!];
const facing = (from: Quaternion, to: Quaternion): 1 | -1 => (from.reduce((sum, part, which) => sum + part * to[which]!, 0) < 0 ? -1 : 1);

export function notedThings(simulation: Simulation, worn: Pick<WornBody, 'atItsHip' | 'onItsBack' | 'onItsBelt'>, pelvis: Vec3, bookShade = 0): ThingsNoted {
  const { book, gliding, boarding } = simulation;
  const noted = (name: ThingName, thing: { readonly isCarried: () => boolean; readonly rods: () => readonly GliderRod[] }, row: Float32Array): ThingNoted => {
    const standing = (at: Vec3): Standing => standingFrom(pelvis, at, thing.isCarried());
    return { row, stands: standing(placeIn(row, ROWS[name].at)), rods: thing.rods().map(({ radius, from, to }) => ({ radius, from: standing(from), to: standing(to) })) };
  };
  return {
    pelvis,
    things: {
      book: noted('book', book, worn.atItsHip(book.pack(new Float32Array(ROWS.book.floats), bookShade), simulation)),
      staff: noted('staff', gliding, worn.onItsBack(gliding.pack(new Float32Array(ROWS.staff.floats)), simulation)),
      board: noted('board', boarding, worn.onItsBelt(boarding.pack(new Float32Array(ROWS.board.floats)), simulation)),
    },
  };
}

function rowBetween(name: ThingName, before: ThingNoted, after: ThingNoted, carriers: Carriers, blend: number): Float32Array {
  const { turn, at, sameWhile } = ROWS[name];
  const isAnother = sameWhile?.named.some((column) => before.row[column] !== after.row[column]) === true;
  const between = after.row.map((newest, column) => {
    const moved = newest - before.row[column]!;
    const staysNewest = Math.abs(moved) > WORN_THINGS.numberLeaps || (isAnother && column >= sameWhile!.from);
    return staysNewest ? newest : newest - moved * (1 - blend);
  });
  const [turnedFrom, turnedTo] = [turnIn(before.row, turn), turnIn(after.row, turn)];
  const way = facing(turnedFrom, turnedTo);
  between.set(turnedTo.map((part, which) => part * blend + turnedFrom[which]! * way * (1 - blend)), turn);
  between.set(shownAt(before.stands, after.stands, carriers, blend), at);
  return between;
}

function rodsBetween(before: readonly RodNoted[], after: readonly RodNoted[], carriers: Carriers, blend: number): readonly GliderRod[] {
  const earlier = before.length === after.length ? before : after;
  return after.map(({ radius, from, to }, which) => ({ radius, from: shownAt(earlier[which]!.from, from, carriers, blend), to: shownAt(earlier[which]!.to, to, carriers, blend) }));
}

export function thingsBetween(before: ThingsNoted, after: ThingsNoted, blend: number, shown: Vec3 = mix(before.pelvis, after.pelvis, blend)): ThingsShown {
  const carriers = { before: before.pelvis, after: after.pelvis, shown };
  return {
    rows: ofEach((name) => rowBetween(name, before.things[name], after.things[name], carriers, blend)),
    rods: THINGS.flatMap((name) => rodsBetween(before.things[name].rods, after.things[name].rods, carriers, blend)),
  };
}

export const thingsNow = (noted: ThingsNoted): ThingsShown => thingsBetween(noted, noted, 1);

export function carriedThings({ pelvis, things }: ThingsNoted, passage: Passage): ThingsNoted {
  const beyond = (name: ThingName): ThingNoted => {
    const { row, stands, rods } = things[name];
    const turned = Float32Array.from(row);
    turned.set(carriedTurning(turnIn(row, ROWS[name].turn), passage), ROWS[name].turn);
    return { row: turned, stands: standingBeyond(stands, passage), rods: rods.map((rod) => ({ ...rod, from: standingBeyond(rod.from, passage), to: standingBeyond(rod.to, passage) })) };
  };
  return { pelvis: passage.point(pelvis), things: ofEach(beyond) };
}
