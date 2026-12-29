/** @central A book as a picture needs it, whether it floats or lies in a hand: where it is and how it is turned, how large, how open, how many sheets lie on the left and which leaves are in flight. `bookNumbers` bends the paper for it once and lays everything out as the shader reads it. It also says which chapters it holds, whether covers bind them or they are loose pages, and how far their writing has turned from the knitted signs into words. HELD_BOOK_ROW is the row of numbers of a book that is carried. */
import type { Quaternion } from '../../math/dual-quaternion.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { LATIN } from '../script/lettering.ts';
import { coverCurve, CURVE_FLOATS, type Leaf, leavesBent, PAGE_BEND, topCurve } from './page-bend.ts';

export const MOST_LEAVES = 3;
export const HELD_BOOK_ROW = { turn: 0, at: 4, scale: 7, open: 8, sheet: 9, flying: 10, leaf: 11, edge: 12, firstChapters: 13, lastChapters: 14, bound: 15, shown: 16, shaded: 17, translated: 18, floats: 20 } as const;

export interface ShownBook {
  readonly turn: Quaternion;
  readonly at: Vec3;
  readonly scale: number;
  readonly open: number;
  readonly sheet: number;
  readonly leaves: readonly Leaf[];
  readonly shown: number;
  readonly shaded: number;
  readonly chapters: readonly string[];
  readonly isBound: boolean;
  readonly translated: number;
}

const HALF = LATIN.length / 2;
const packedHalf = (chapters: readonly string[], half: string): number => [...half].reduce((sum, sign, bit) => sum + (chapters.includes(sign) ? 2 ** bit : 0), 0);
export const packedChapters = (chapters: readonly string[]): readonly [number, number] => [packedHalf(chapters, LATIN.slice(0, HALF)), packedHalf(chapters, LATIN.slice(HALF))];
export const unpackedChapters = (first: number, last: number): readonly string[] => [...LATIN].filter((_, index) => ((index < HALF ? first : last) >> (index % HALF)) & 1);

const HEADER = 16;
const CURVE = (PAGE_BEND.knots + 1) * CURVE_FLOATS;
export const BOOK_NUMBERS = HEADER + (2 + MOST_LEAVES) * CURVE;

export function bookNumbers({ turn, at, scale, open, leaves, shown, shaded, isBound, translated }: ShownBook): Float32Array<ArrayBuffer> {
  const numbers = new Float32Array(BOOK_NUMBERS);
  numbers.set([...turn, ...at, scale, open, shown, shaded, 0, Number(isBound), translated]);
  [coverCurve(open), topCurve(open), ...leavesBent(leaves, open)].forEach((curve, index) => numbers.set(curve, HEADER + index * CURVE));
  return numbers;
}

export function heldBook(row: Float32Array): ShownBook {
  const R = HELD_BOOK_ROW;
  const isFlying = row[R.flying]! > 0.5;
  return {
    turn: [row[0]!, row[1]!, row[2]!, row[3]!],
    at: [row[R.at]!, row[R.at + 1]!, row[R.at + 2]!],
    scale: row[R.scale]!,
    open: row[R.open]!,
    sheet: Math.round(row[R.sheet]!),
    leaves: isFlying ? [{ flown: row[R.leaf]!, edge: row[R.edge]! > 0.5 ? 'leads' : 'trails' }] : [],
    shown: row[R.shown]!,
    shaded: row[R.shaded]!,
    chapters: unpackedChapters(row[R.firstChapters]!, row[R.lastChapters]!),
    isBound: row[R.bound]! > 0.5,
    translated: row[R.translated]!,
  };
}
