/** @central The parts of the floating book as sheets of small squares that the shader bends into place. A corner says how far it is from the spine, how high on the page, how deep in the block of pages, which part it belongs to, which half, and which way its side looks. The text and the signs that rise from the book are laid out here too. */
import { KNITTED, LATIN, signOf } from '../../world/script/lettering.ts';
import { BOOK } from '../../world/cave/book-measures.ts';
import { type PageSign } from '../../world/cave/cave-book.ts';
import { knotAt, PAGE_BEND, PAGE_KNOTS } from '../../world/cave/page-bend.ts';
import { PAPER_NET } from '../../world/cave/page-net.ts';
import { signFrame, signPlace } from '../script/sign-atlas.ts';

export const BOOK_PARTS = ['cover', 'spine', 'block', 'leaf'] as const;
export type BookPart = (typeof BOOK_PARTS)[number];
export const BOOK_FACES = ['toReader', 'fromReader', 'outward', 'up', 'down', 'inward'] as const;
export type BookFace = (typeof BOOK_FACES)[number];

export const BOOK_VERTEX_FLOATS = 6;
export const PAGE_VERTEX_FLOATS = 4;
export const RISING_FLOATS = 6;
export const BOOK_MESH = { fan: 4, rising: 16 } as const;

type Share = (first: number, second: number) => readonly [along: number, up: number, deep: number];

const HALVES = [1, -1] as const;
const along = PAGE_BEND.knots;

function sheet(part: BookPart, half: number, face: BookFace, first: number, second: number, at: Share): number[] {
  const corner = (i: number, j: number): readonly number[] => [...at(i / first, j / second), BOOK_PARTS.indexOf(part), half, BOOK_FACES.indexOf(face)];
  const square = (i: number, j: number): number[] => [...corner(i, j), ...corner(i + 1, j), ...corner(i + 1, j + 1), ...corner(i, j), ...corner(i + 1, j + 1), ...corner(i, j + 1)];
  return Array.from({ length: first * second }, (_, index) => square(index % first, Math.floor(index / first))).flat();
}

function boxed(part: BookPart, half: number): number[] {
  return [
    ...sheet(part, half, 'toReader', 1, 1, (s, v) => [s, v, 1]),
    ...sheet(part, half, 'fromReader', 1, 1, (s, v) => [s, v, 0]),
    ...sheet(part, half, 'outward', 1, 1, (q, v) => [1, v, q]),
    ...sheet(part, half, 'inward', 1, 1, (q, v) => [0, v, q]),
    ...sheet(part, half, 'up', 1, 1, (s, q) => [s, 1, q]),
    ...sheet(part, half, 'down', 1, 1, (s, q) => [s, 0, q]),
  ];
}

function pageBlock(half: number): number[] {
  const { fan } = BOOK_MESH;
  return [
    ...sheet('block', half, 'toReader', along, 1, (s, v) => [knotAt(s * along), v, 1]),
    ...sheet('block', half, 'outward', fan, 1, (q, v) => [1, v, q]),
    ...sheet('block', half, 'up', along, fan, (s, q) => [knotAt(s * along), 1, q]),
    ...sheet('block', half, 'down', along, fan, (s, q) => [knotAt(s * along), 0, q]),
  ];
}

export function bookBody(): { readonly vertices: Float32Array<ArrayBuffer>; readonly still: number; readonly leaf: number } {
  const still = [...HALVES.flatMap((half) => [...boxed('cover', half), ...pageBlock(half)]), ...boxed('spine', 1)];
  const leaf = sheet('leaf', 1, 'toReader', along, PAPER_NET.rows, (s, v) => [knotAt(s * along), v, 1]);
  return { vertices: new Float32Array([...still, ...leaf]), still: still.length / BOOK_VERTEX_FLOATS, leaf: leaf.length / BOOK_VERTEX_FLOATS };
}

export interface PageRun {
  readonly first: number;
  readonly count: number;
}

const isBackOf = (page: number): boolean => page % 2 === 1;

export function cutAtKnots(from: number, to: number, isBack: boolean): readonly (readonly [number, number])[] {
  const knots = PAGE_KNOTS.map((share) => (isBack ? 1 - share : share)).filter((share) => share > from && share < to).sort((a, b) => a - b);
  const cuts = [from, ...knots, to];
  return cuts.slice(1).map((cut, index) => [cuts[index]!, cut] as const);
}

export function cutAtRows(from: number, to: number): readonly (readonly [number, number])[] {
  const { rows } = PAPER_NET;
  if (to - from <= 1 / rows) return [[from, to]];
  const cuts = [from, ...Array.from({ length: rows + 1 }, (_, row) => row / rows).filter((row) => row > from && row < to), to];
  return cuts.slice(1).map((cut, index) => [cuts[index]!, cut] as const);
}

function signCorners({ sign, x, y, size: letter }: PageSign, isBack: boolean): number[] {
  const { left, right, top, bottom } = signPlace(sign);
  const frame = signFrame(sign);
  const from = (x - frame.aside * letter) / BOOK.page.wide;
  const wide = (frame.wide * letter) / BOOK.page.wide;
  const [foot, head] = [(y + frame.bottom * letter) / BOOK.page.tall, (y + frame.top * letter) / BOOK.page.tall];
  const corner = (on: number, up: number): readonly number[] => [on, up, left + ((right - left) * (on - from)) / wide, bottom + ((top - bottom) * (up - foot)) / (head - foot)];
  const rows = cutAtRows(foot, head);
  return cutAtKnots(from, from + wide, isBack).flatMap(([a, b]) => rows.flatMap(([low, high]) => [...corner(a, low), ...corner(b, low), ...corner(b, high), ...corner(a, low), ...corner(b, high), ...corner(a, high)]));
}

export function pageText(pages: readonly (readonly PageSign[])[]): { readonly vertices: Float32Array<ArrayBuffer>; readonly runs: readonly PageRun[] } {
  const laid = pages.map((page, index) => page.flatMap((sign) => signCorners(sign, isBackOf(index))));
  let first = 0;
  const runs = laid.map(({ length }): PageRun => {
    const run = { first, count: length / PAGE_VERTEX_FLOATS };
    first += run.count;
    return run;
  });
  return { vertices: new Float32Array(laid.flat()), runs };
}

export function risingSigns(): Float32Array<ArrayBuffer> {
  const letters = [...LATIN].map((letter) => signOf(KNITTED, letter));
  return new Float32Array(Array.from({ length: BOOK_MESH.rising }, (_, index) => {
    const sign = letters[(index * 11 + 3) % letters.length]!;
    const { left, top, right, bottom } = signPlace(sign);
    const { wide, tall } = signFrame(sign);
    return [left, top, right, bottom, wide / tall, index / BOOK_MESH.rising];
  }).flat());
}
