/** @central A book as a picture needs it, whether it floats or lies in a hand: where it is and how it is turned, how large, how open, how many sheets lie on the left and which leaves are in flight. `bookNumbers` bends the paper for it once and lays everything out as the shader reads it; a leaf that hands hold brings `paper`, how far each point of it is from its plain curve; a loose double page that is bent as paper brings `spread`, every point of it, and is drawn from that alone. It also says which chapters it holds, whether covers bind them or they are loose pages, and how far their writing has turned from the knitted signs into words. HELD_BOOK_ROW is the row of numbers of a book that is carried. */
import type { Quaternion } from '../../math/dual-quaternion.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { LATIN } from '../script/lettering.ts';
import { coverCurve, CURVE_FLOATS, type Curve, type Leaf, leavesBent, PAGE_BEND, topCurve } from './page-bend.ts';
import { bentPaper, PAPER_FLOATS, PAPER_NUMBERS, SPREAD_HALVES, spreadPaper } from './page-net.ts';

export const MOST_LEAVES = 3;
export const HELD_BOOK_ROW = { turn: 0, at: 4, scale: 7, open: 8, shaded: 9, translated: 10, sheet: 11, flying: 12, leaf: 13, edge: 14, firstChapters: 15, lastChapters: 16, bound: 17, shown: 18, paper: 19, floats: 19 + PAPER_FLOATS } as const;

export interface ShownBook {
  readonly turn: Quaternion;
  readonly at: Vec3;
  readonly scale: number;
  readonly open: number;
  readonly sheet: number;
  readonly leaves: readonly Leaf[];
  readonly paper?: Float32Array;
  readonly spread?: Float32Array;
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
const PAPER = HEADER + (2 + MOST_LEAVES) * CURVE;
export const BOOK_NUMBERS = PAPER + SPREAD_HALVES.length * PAPER_NUMBERS;
export const PAPERED = { not: 0, leaf: 1, spread: 2 } as const;

export function bookNumbers({ turn, at, scale, open, leaves, shown, shaded, isBound, translated, paper, spread }: ShownBook): Float32Array<ArrayBuffer> {
  const isPaper = paper !== undefined && leaves.length === 1;
  const numbers = new Float32Array(spread ? BOOK_NUMBERS : isPaper ? PAPER + PAPER_NUMBERS : PAPER);
  const bent: readonly Curve[] = leavesBent(leaves, open);
  numbers.set([...turn, ...at, scale, open, shown, shaded, 0, Number(isBound), translated, spread ? PAPERED.spread : isPaper ? PAPERED.leaf : PAPERED.not]);
  if (spread) spreadPaper(spread).forEach((half, which) => numbers.set(half, PAPER + which * PAPER_NUMBERS));
  else if (isPaper) numbers.set(bentPaper(bent[0]!, paper), PAPER);
  [coverCurve(open), topCurve(open), ...bent].forEach((curve, index) => numbers.set(curve, HEADER + index * CURVE));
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
    ...(isFlying && { paper: row.subarray(R.paper, R.paper + PAPER_FLOATS) }),
    shown: row[R.shown]!,
    shaded: row[R.shaded]!,
    chapters: unpackedChapters(row[R.firstChapters]!, row[R.lastChapters]!),
    isBound: row[R.bound]! > 0.5,
    translated: row[R.translated]!,
  };
}
