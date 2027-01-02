/** @central One list of what stands where, for the card that draws it and for whoever walks into it. A thing is laid in a cell of its layer, once, on the processor. Both read that list, so nothing is ever drawn that cannot be touched, or met where nothing is drawn. A row is three numbers: cell, face and kind packed in one, where in its cell the thing stands, and one measure of it, such as its turn or its height. `nearOf` finds who stands round a place in one look, and `topOf` how high the widest outline of a thing stands over a place, for feet. */
import { dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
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
  return (position) => {
    const [x, y, z] = onLevel(position);
    return bins.get(binKey(binOf(x), binOf(y), binOf(z))) ?? NOBODY;
  };
}

const isOver = ({ at, half, isRound }: Outline, ahead: number, aside: number): boolean => {
  const [x, z] = [(ahead - at[0]) / half[0], (aside - at[1]) / half[1]];
  return isRound ? x * x + z * z < 1 : Math.abs(x) < 1 && Math.abs(z) < 1;
};

export function topOver({ foot, ahead, aside }: BuiltFrame, outlines: readonly Outline[], direction: Vec3): number {
  const radius = Math.hypot(...foot);
  const away = sub(scale(normalize(direction), radius), foot);
  const [x, z] = [dot(away, ahead), dot(away, aside)];
  return outlines.reduce((top, outline) => (isOver(outline, x, z) ? Math.max(top, radius + outline.tall) : top), -Infinity);
}

export const topAmong = <Solid extends BuiltFrame>(near: (position: Vec3) => readonly Solid[], outlinesOf: (solid: Solid) => readonly Outline[]) => (direction: Vec3): number => {
  let top = -Infinity;
  for (const solid of near(direction)) top = Math.max(top, topOver(solid, outlinesOf(solid), direction));
  return top;
};

export const allStanding = (groups: readonly StandingSolids[]): StandingSolids => ({
  near: (position) => groups.flatMap(({ near }) => near(position)),
  topAt: (direction) => groups.reduce((top, { topAt }) => Math.max(top, topAt(direction)), -Infinity),
});
