/** @central One list of what stands where, for the card that draws it and for whoever walks into it. A thing is laid in a cell of its layer, once, on the processor. Both read that list, so nothing is ever drawn that cannot be touched, or met where nothing is drawn. A row is three numbers: cell, face and kind packed in one, where in its cell the thing stands, and one measure of it, such as its turn or its height. `nearOf` finds who stands round a place in one look, and `topOf` how high the widest outline of a thing stands over a place, for feet. */
import { lastAsked } from '../math/made-once.ts';
import { scale, type Vec3 } from '../math/vec3.ts';
import type { BuiltFrame } from './bridges/bridge-ground.ts';
import { PLANET } from './terrain-params.ts';

export type LatticeCell = readonly [x: number, y: number, face: number];

export interface LaidRow {
  readonly cell: LatticeCell;
  readonly kind: number;
  readonly part: readonly [x: number, y: number];
  readonly measure: number;
}

export interface LaidList {
  readonly count: number;
  readonly words: Uint32Array<ArrayBuffer>;
}

export interface StandingSolid<Kind extends string = string> extends BuiltFrame {
  readonly kind: Kind;
  readonly long: number;
  readonly size?: number;
}

export interface Outline {
  readonly at: readonly [ahead: number, aside: number];
  readonly half: readonly [ahead: number, aside: number];
  readonly isRound: boolean;
  readonly tall: number;
}

export interface StandingSolids {
  readonly near: (position: Vec3) => readonly StandingSolid[];
  readonly topAt: (direction: Vec3) => number;
}

export const LAID_LIST = { kindBits: 3, cellBits: 11, most: 5460, binMetres: 4, looksOn: 2 } as const;

const { kindBits, cellBits, most, binMetres, looksOn } = LAID_LIST;
const NOBODY: readonly never[] = [];
export const LAID_ROW_WORDS = 3;
const WORDS_IN_ONE = 4;
const SHARE_BITS = 16;
const SHARES = 2 ** SHARE_BITS - 1;
const WORD_BYTES = 4;
const BIN_SPAN = 2 ** 12;

export const cellKey = ([x, y, face]: LatticeCell): number => (face << (2 * cellBits)) | (x << cellBits) | y;

export const IN_THE_MIDDLE = [0.5, 0.5] as const;
const shareWord = ([x, y]: readonly [number, number]): number => (Math.round(y * SHARES) << SHARE_BITS) | Math.round(x * SHARES);

export function laidRows(rows: readonly LaidRow[]): LaidList {
  if (rows.length > most) throw new RangeError(`a list of ${rows.length} things is longer than the ${most} a card takes`);
  const inOrder = rows.toSorted((one, other) => cellKey(one.cell) - cellKey(other.cell));
  const words = new Uint32Array(Math.max(1, Math.ceil((rows.length * LAID_ROW_WORDS) / WORDS_IN_ONE)) * WORDS_IN_ONE);
  const view = new DataView(words.buffer);
  inOrder.forEach(({ cell, kind, part, measure }, nth) => {
    const first = nth * LAID_ROW_WORDS;
    words[first] = (cellKey(cell) << kindBits) | kind;
    words[first + 1] = shareWord(part);
    view.setFloat32((first + 2) * WORD_BYTES, measure, true);
  });
  return { count: rows.length, words };
}

const LEVEL = PLANET.radius;
const onLevel = (place: Vec3): Vec3 => scale(place, LEVEL / Math.hypot(...place));
const binOf = (metres: number): number => Math.floor(metres / binMetres) + BIN_SPAN / 2;
const binKey = (x: number, y: number, z: number): number => (x * BIN_SPAN + y) * BIN_SPAN + z;
const binAt = ([x, y, z]: Vec3): number => {
  const onto = LEVEL / Math.sqrt(x * x + y * y + z * z);
  return binKey(binOf(x * onto), binOf(y * onto), binOf(z * onto));
};

export function nearOf<Solid extends BuiltFrame>(solids: readonly Solid[], reachOf: (solid: Solid) => number): (position: Vec3) => readonly Solid[] {
  const bins = new Map<number, Solid[]>();
  for (const solid of solids) {
    const reach = reachOf(solid) + looksOn;
    const [low, high] = [-reach, reach].map((by) => onLevel(solid.foot).map((metres) => binOf(metres + by))) as [number[], number[]];
    for (let x = low[0]!; x <= high[0]!; x++) for (let y = low[1]!; y <= high[1]!; y++) for (let z = low[2]!; z <= high[2]!; z++) {
      const key = binKey(x, y, z);
      const bin = bins.get(key);
      if (bin) bin.push(solid);
      else bins.set(key, [solid]);
    }
  }
  return (position) => bins.get(binAt(position)) ?? NOBODY;
}

const isOver = ({ at, half, isRound }: Outline, ahead: number, aside: number): boolean => {
  const [x, z] = [(ahead - at[0]) / half[0], (aside - at[1]) / half[1]];
  return isRound ? x * x + z * z < 1 : Math.abs(x) < 1 && Math.abs(z) < 1;
};

export function topOver({ foot, ahead, aside }: BuiltFrame, outlines: readonly Outline[], [x, y, z]: Vec3): number {
  const radius = Math.sqrt(foot[0] * foot[0] + foot[1] * foot[1] + foot[2] * foot[2]);
  const onto = radius / Math.sqrt(x * x + y * y + z * z);
  const [awayX, awayY, awayZ] = [x * onto - foot[0], y * onto - foot[1], z * onto - foot[2]];
  const toAhead = awayX * ahead[0] + awayY * ahead[1] + awayZ * ahead[2];
  const toAside = awayX * aside[0] + awayY * aside[1] + awayZ * aside[2];
  let top = -Infinity;
  for (const outline of outlines) if (isOver(outline, toAhead, toAside)) top = Math.max(top, radius + outline.tall);
  return top;
}

export const topAmong = <Solid extends BuiltFrame>(near: (position: Vec3) => readonly Solid[], outlinesOf: (solid: Solid) => readonly Outline[]) => (direction: Vec3): number => {
  let top = -Infinity;
  for (const solid of near(direction)) top = Math.max(top, topOver(solid, outlinesOf(solid), direction));
  return top;
};

export function allStanding(groups: readonly StandingSolids[]): StandingSolids {
  const standing = new Map<number, readonly StandingSolids[]>();
  let last: { readonly bin: number; readonly found: readonly StandingSolids[] } | undefined;
  const standingBy = (position: Vec3): readonly StandingSolids[] => {
    const bin = binAt(position);
    if (last?.bin === bin) return last.found;
    const found = standing.get(bin) ?? groups.filter(({ near }) => near(position).length > 0);
    standing.set(bin, found);
    last = { bin, found };
    return found;
  };
  return {
    near: (position) => standingBy(position).flatMap(({ near }) => near(position)),
    topAt: lastAsked((direction: Vec3) => standingBy(direction).reduce((top, { topAt }) => Math.max(top, topAt(direction)), -Infinity)),
  };
}
