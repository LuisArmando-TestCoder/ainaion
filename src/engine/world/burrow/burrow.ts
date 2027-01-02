/** @central Grows a burrow: a hall behind an entrance, hallways that wind through the rock on several levels, stairs that never lie over one another, and rooms scattered along them, each with windows cut through to the open air where the face of the rock is near and even. It takes a recipe, a wish for every room, and the rock round it as metres of depth, and knows nothing else of where it is. Every room, stair and the hall claims a stretch of its level for itself, so nothing can stand in anything else, and a hallway joins the stretches in order, so everything can be reached. Where the rock has no place for a wish it says so instead of leaving the room out. */
import { type Dice, diceOf } from '../dice.ts';
import { type Block, block, type BurrowSpot, middleOf, type Reach } from './block.ts';

export const OUTSIDE = 'outside';

export type Rock = (spot: BurrowSpot) => number;
export type CellKind = 'hall' | 'hallway' | 'stairs' | 'room';

export interface Cell extends Block {
  readonly name: string;
  readonly kind: CellKind;
  readonly level: number;
  readonly dice: number;
  readonly doorAt: 'near' | 'far';
}

export interface Opening {
  readonly half: number;
  readonly tall: number;
  readonly rise: number;
}

export interface Doorway extends Block {
  readonly from: string;
  readonly to: string;
  readonly through: 0 | 2;
  readonly closes: 'door' | 'glass' | 'never';
  readonly rise: number;
}

export interface RoomWish {
  readonly name: string;
  readonly deep: number;
  readonly wide: number;
  readonly tall: number;
  readonly windows: number;
}

export interface BurrowRecipe {
  readonly seed: number;
  readonly storey: number;
  readonly wall: number;
  readonly cover: number;
  readonly levels: Reach;
  readonly along: Reach;
  readonly into: Reach;
  readonly apart: number;
  readonly hall: { readonly front: number; readonly deep: number; readonly wide: number; readonly tall: number };
  readonly hallway: { readonly wide: number; readonly tall: number; readonly winds: Reach };
  readonly stairs: { readonly deep: number; readonly wide: number; readonly tall: number; readonly asides: readonly number[] };
  readonly gate: Opening;
  readonly door: Opening;
  readonly arch: Opening;
  readonly balcony: Opening;
  readonly window: Opening & { readonly sill: number; readonly proud: number; readonly framed: number; readonly deepest: number; readonly uneven: number; readonly outlook: number; readonly aside: number };
  readonly tries: number;
  readonly attempts: number;
}

export interface BurrowWindow {
  readonly cell: string;
  readonly at: BurrowSpot;
  readonly fallsBack: number;
}

export interface Burrow {
  readonly cells: readonly Cell[];
  readonly doorways: readonly Doorway[];
  readonly windows: readonly BurrowWindow[];
}

interface Station {
  readonly cell?: Cell;
  readonly aside: Reach;
  readonly back: number;
  readonly isFree: boolean;
}

interface Placed {
  readonly cell: Cell;
  readonly windows: readonly BurrowWindow[];
}

const SAMPLE = 0.8;
const STEP = 0.25;
const LONGEST = 6;
const HIDDEN = 1e-3;
const TURNS = { from: 0.35, over: 0.3, reach: 1.6 } as const;

export const floorOf = ({ storey }: Pick<BurrowRecipe, 'storey'>, level: number): number => level * storey;

const samplesOf = ([from, to]: Reach): readonly number[] => {
  const steps = Math.max(1, Math.ceil((to - from) / SAMPLE));
  return Array.from({ length: steps + 1 }, (_, step) => from + ((to - from) * step) / steps);
};

export type Cover = (up: number, aside: number) => number;

export function coverOf(rock: Rock, { cover, into: [from, to] }: Pick<BurrowRecipe, 'cover' | 'into'>): Cover {
  const known = new Map<string, number>();
  const measured = (up: number, aside: number): number => {
    let ahead = to;
    for (const step of [STEP * 4, STEP]) while (ahead > from && rock([ahead - step, up, aside]) >= cover) ahead -= step;
    return ahead;
  };
  return (up, aside) => {
    const key = `${up},${aside}`;
    const met = known.get(key) ?? measured(up * SAMPLE, aside * SAMPLE);
    known.set(key, met);
    return met;
  };
}

const gridOver = ([from, to]: Reach): readonly number[] => Array.from({ length: Math.ceil(to / SAMPLE) - Math.floor(from / SAMPLE) + 1 }, (_, nth) => Math.floor(from / SAMPLE) + nth);
const firstDeep = (cover: Cover, up: Reach, aside: Reach): number => Math.max(...gridOver(up).flatMap((high) => gridOver(aside).map((along) => cover(high, along))));
export const isDeep = (cover: Cover, { low, high }: Block): boolean => low[0] >= firstDeep(cover, [low[1], high[1]], [low[2], high[2]]) - STEP;

function faceAt(rock: Rock, from: number, up: number, aside: number, reach: number): number {
  let ahead = from;
  for (const step of [0.6, 0.1]) while (ahead > from - reach && rock([ahead - step, up, aside]) > 0) ahead -= step;
  return ahead;
}

export function windowIn(rock: Rock, { window }: BurrowRecipe, cell: Cell, aside: number): BurrowWindow | undefined {
  const { half, tall, sill, framed, proud, deepest, uneven, outlook } = window;
  const up = cell.low[1] + sill;
  const reach = deepest + 2;
  const faces = [-1, -0.5, 0, 0.5, 1].flatMap((side) => [-framed, tall / 2, tall + framed].map((over) => faceAt(rock, cell.low[0], up + over, aside + side * (half + framed), reach)));
  const [nearest, farthest] = [Math.min(...faces), Math.max(...faces)];
  const at = nearest - proud;
  const isShutIn = samplesOf([0, outlook]).some((metres) => rock([at - metres, up + tall / 2, aside]) > 0);
  return cell.low[0] - at > deepest || farthest - nearest > uneven || isShutIn ? undefined : { cell: cell.name, at: [at, up, aside], fallsBack: farthest - at };
}

function windowsIn(rock: Rock, recipe: BurrowRecipe, cell: Cell, count: number): readonly BurrowWindow[] | undefined {
  const wide = (cell.high[2] - cell.low[2]) / count;
  const { half, aside: margin } = recipe.window;
  const found = Array.from({ length: count }, (_, nth): BurrowWindow | undefined => {
    const [from, to] = [cell.low[2] + nth * wide + half + margin, cell.low[2] + (nth + 1) * wide - half - margin];
    const offered = samplesOf([from, Math.max(from, to)]).flatMap((aside) => windowIn(rock, recipe, cell, aside) ?? []);
    return offered.sort((one, other) => other.at[0] - one.at[0])[0];
  });
  return found.some((each) => each === undefined) ? undefined : (found as BurrowWindow[]);
}

export const holeAhead = (from: string, to: string, ahead: Reach, floor: number, aside: number, { half, tall, rise }: Opening, closes: Doorway['closes']): Doorway => ({ from, to, through: 0, closes, rise, ...block(ahead, [floor, floor + tall], [aside - half, aside + half]) });
export const holeAside = (from: string, to: string, aside: Reach, floor: number, ahead: number, { half, tall, rise }: Opening, closes: Doorway['closes']): Doorway => ({ from, to, through: 2, closes, rise, ...block([ahead - half, ahead + half], [floor, floor + tall], aside) });

const besideToo = ({ apart }: BurrowRecipe, [from, to]: Reach): Reach => [from - TURNS.reach * apart, to + TURNS.reach * apart];

function isHallwayDeep(recipe: BurrowRecipe, cover: Cover, level: number, aside: Reach, back: number): boolean {
  const { hallway: { wide, tall } } = recipe;
  const floor = floorOf(recipe, level);
  return isDeep(cover, block([back, back + wide], [floor, floor + tall], besideToo(recipe, aside)));
}

const areApart = (one: Reach, other: Reach, metres: number): boolean => one[0] - other[1] >= metres || other[0] - one[1] >= metres;

function claimFixed(recipe: BurrowRecipe, cover: Cover, dice: Dice): { readonly levels: readonly Station[][]; readonly stairs: readonly Cell[] } {
  const { levels: [lowest, highest], hall, stairs, hallway, wall } = recipe;
  const stations = Array.from({ length: highest - lowest + 1 }, (): Station[] => []);
  const hallAt = block([hall.front, hall.front + hall.deep], [0, hall.tall], [-hall.wide / 2, hall.wide / 2]);
  const own: Station = { cell: { name: 'hall', kind: 'hall', level: 0, dice: dice(), doorAt: 'far', ...hallAt }, aside: [hallAt.low[2], hallAt.high[2]], back: hallAt.high[0] + wall, isFree: false };
  stations[-lowest]!.push(own);
  if (hall.tall > recipe.storey) stations[1 - lowest]!.push(own);
  const flights = Array.from({ length: highest - lowest }, (_, nth) => nth + lowest).map((level): Cell => {
    const middle = stairs.asides[(level - lowest) % stairs.asides.length]!;
    const aside: Reach = [middle - stairs.wide / 2, middle + stairs.wide / 2];
    const floor = floorOf(recipe, level);
    const back = firstDeep(cover, [floor, floor + recipe.storey + hallway.tall], besideToo(recipe, aside));
    const front = back + hallway.wide + wall + dice() * hallway.winds[1];
    return { name: `stairs ${level}`, kind: 'stairs', level, dice: dice(), doorAt: 'near', ...block([front, front + stairs.deep], [floor, floor + stairs.tall], aside) };
  });
  for (const cell of flights) for (const level of [cell.level, cell.level + 1]) stations[level - lowest]!.push({ cell, aside: [cell.low[2], cell.high[2]], back: cell.low[0] - wall - hallway.wide, isFree: false });
  return { levels: stations, stairs: flights };
}

function placeWish(recipe: BurrowRecipe, rock: Rock, cover: Cover, dice: Dice, wish: RoomWish, level: number, taken: readonly Station[]): { readonly station: Station; readonly placed: Placed } | undefined {
  const { along: [left, right], apart, wall, hallway } = recipe;
  const floor = floorOf(recipe, level);
  const up: Reach = [floor, floor + wish.tall];
  const middle = left + wish.wide / 2 + dice() * (right - left - wish.wide);
  const aside: Reach = [middle - wish.wide / 2, middle + wish.wide / 2];
  if (!taken.every((station) => areApart(aside, station.aside, apart))) return undefined;
  const behind = firstDeep(cover, up, aside);
  const isLit = wish.windows > 0;
  const low = isLit ? behind : behind + hallway.wide + wall + dice() * hallway.winds[1];
  const cell: Cell = { name: wish.name, kind: 'room', level, dice: dice(), doorAt: isLit ? 'far' : 'near', ...block([low, low + wish.deep], up, aside) };
  const back = isLit ? cell.high[0] + wall : low - wall - hallway.wide;
  if (!isDeep(cover, cell) || !isHallwayDeep(recipe, cover, level, aside, back)) return undefined;
  const windows = isLit ? windowsIn(rock, recipe, cell, wish.windows) : [];
  if (!windows) return undefined;
  return { station: { cell, aside, back, isFree: true }, placed: { cell, windows } };
}

function claimRooms(recipe: BurrowRecipe, rock: Rock, cover: Cover, dice: Dice, wishes: readonly RoomWish[], levels: readonly Station[][]): readonly Placed[] {
  return wishes.map((wish) => {
    for (let round = 0; round < recipe.tries; round++) {
      const free = levels.map((stations) => stations.filter(({ isFree }) => isFree).length);
      const order = levels.map((_, nth) => nth).sort((one, other) => free[one]! - free[other]! || one - other);
      const nth = order[Math.min(order.length - 1, Math.floor((round / recipe.tries) * order.length))]!;
      const found = placeWish(recipe, rock, cover, dice, wish, nth + recipe.levels[0], levels[nth]!);
      if (!found) continue;
      levels[nth]!.push(found.station);
      return found.placed;
    }
    throw new Error(`the rock has no place for ${wish.name}`);
  });
}

function withBends(recipe: BurrowRecipe, cover: Cover, dice: Dice, level: number, stations: readonly Station[]): readonly Station[] {
  const { apart, hallway: { tall, winds } } = recipe;
  const floor = floorOf(recipe, level);
  const sorted = [...stations].sort((one, other) => one.aside[0] - other.aside[0]);
  return sorted.flatMap((station, nth): readonly Station[] => {
    const next = sorted[nth + 1];
    if (!next || next.aside[0] - station.aside[1] <= 2 * apart) return [station];
    const [from, to] = [station.aside[1] + apart, next.aside[0] - apart];
    const pieces = Math.ceil((to - from + apart) / (LONGEST + apart));
    const long = (to - from - (pieces - 1) * apart) / pieces;
    return [station, ...Array.from({ length: pieces }, (_, piece): Station => {
      const aside: Reach = [from + piece * (long + apart), from + piece * (long + apart) + long];
      const back = firstDeep(cover, [floor, floor + tall], besideToo(recipe, aside));
      return { aside, back: back + dice() * winds[1], isFree: true };
    })];
  });
}

interface Hallways {
  readonly cells: readonly Cell[];
  readonly doorways: readonly Doorway[];
}

function windThrough(recipe: BurrowRecipe, dice: Dice, level: number, stations: readonly Station[]): Hallways {
  const { hallway: { wide, tall, winds }, wall, arch, door, balcony, storey } = recipe;
  const floor = floorOf(recipe, level);
  const up: Reach = [floor, floor + tall];
  const sorted = [...stations].sort((one, other) => one.aside[0] - other.aside[0]);
  const cells: Cell[] = [];
  const doorways: Doorway[] = [];
  const lay = (ahead: Reach, aside: Reach): Cell => {
    const cell: Cell = { name: `hallway ${level}.${cells.length}`, kind: 'hallway', level, dice: dice(), doorAt: 'near', ...block(ahead, up, aside) };
    cells.push(cell);
    return cell;
  };
  const enter = ({ cell, back }: Station, own: Cell): void => {
    if (!cell) return;
    const aside = middleOf(cell, 2);
    if (cell.kind === 'stairs') doorways.push(holeAhead(own.name, cell.name, [back + wide, cell.low[0]], floor, aside, arch, 'never'));
    else if (cell.kind === 'hall') doorways.push(holeAhead(cell.name, own.name, [cell.high[0], back], floor, aside, level === 0 ? arch : balcony, 'never'));
    else if (cell.doorAt === 'far') doorways.push(holeAhead(cell.name, own.name, [cell.high[0], back], floor, aside, door, 'door'));
    else doorways.push(holeAhead(own.name, cell.name, [back + wide, cell.low[0]], floor, aside, door, 'door'));
  };
  let begins = sorted[0]!.aside[0];
  sorted.forEach((station, nth) => {
    const next = sorted[nth + 1];
    const { back } = station;
    if (!next) {
      enter(station, lay([back, back + wide], [begins, station.aside[1]]));
      return;
    }
    const gap = next.aside[0] - station.aside[1];
    const turns = station.aside[1] + wall + (gap - 2 * wall - wide) * (TURNS.from + TURNS.over * dice());
    const own = lay([back, back + wide], [begins, turns - wall]);
    enter(station, own);
    const isLevel = Math.abs(next.back - back) < HIDDEN + winds[0];
    const deepest = Math.max(back, next.back) + wide + (isLevel ? winds[0] : 0) + dice() * winds[1];
    const bend = lay([Math.min(back, next.back), deepest], [turns, turns + wide]);
    doorways.push(holeAside(own.name, bend.name, [turns - wall, turns], floor, back + wide / 2, arch, 'never'));
    doorways.push(holeAside(bend.name, `hallway ${level}.${cells.length}`, [turns + wide, turns + wide + wall], floor, next.back + wide / 2, arch, 'never'));
    begins = turns + wide + wall;
  });
  if (storey < tall + wall) throw new Error('the hallways of one level reach into the next');
  return { cells, doorways };
}

function grownWith(recipe: BurrowRecipe, wishes: readonly RoomWish[], rock: Rock, cover: Cover, seed: number): Burrow {
  const dice = diceOf(seed, 5);
  const { levels, stairs } = claimFixed(recipe, cover, dice);
  const rooms = claimRooms(recipe, rock, cover, dice, wishes, levels);
  const hallways = levels.map((stations, nth) => windThrough(recipe, dice, nth + recipe.levels[0], withBends(recipe, cover, dice, nth + recipe.levels[0], stations)));
  const windows = rooms.flatMap((room) => room.windows);
  const hall = levels[-recipe.levels[0]]!.find(({ cell }) => cell?.kind === 'hall')!.cell!;
  const cells = [hall, ...stairs, ...rooms.map(({ cell }) => cell), ...hallways.flatMap((own) => own.cells)];
  return {
    cells,
    windows,
    doorways: [
      holeAhead(OUTSIDE, hall.name, [0, recipe.hall.front], 0, 0, recipe.gate, 'door'),
      ...hallways.flatMap((own) => own.doorways),
      ...windows.map(({ cell, at }) => holeAhead(OUTSIDE, cell, [at[0], cells.find(({ name }) => name === cell)!.low[0]], at[1], at[2], recipe.window, 'glass')),
    ],
  };
}

export function growBurrow(recipe: BurrowRecipe, wishes: readonly RoomWish[], rock: Rock): Burrow {
  const attempts: string[] = [];
  const cover = coverOf(rock, recipe);
  for (let attempt = 0; attempt < recipe.attempts; attempt++) {
    try {
      const burrow = grownWith(recipe, wishes, rock, cover, recipe.seed + attempt);
      const bare = burrow.cells.find((cell) => !isDeep(cover, cell));
      if (!bare) return burrow;
      attempts.push(`${bare.name} breaks out of the rock`);
    } catch (error) {
      attempts.push((error as Error).message);
    }
  }
  throw new Error(`no burrow fits here: ${[...new Set(attempts)].join('; ')}`);
}
