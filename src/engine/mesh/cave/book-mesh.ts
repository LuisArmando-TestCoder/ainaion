/** @central The parts of the floating book as sheets of small squares that the shader bends into place. A corner says how far it is from the spine, how high on the page, how deep in the block of pages, which part it belongs to, which half, and which way its side looks. The text and the signs that rise from the book are laid out here too. */
import { SCRIPT } from '../../world/script/alphabet.ts';
import { BOOK, type PageSign } from '../../world/cave/cave-book.ts';
import { SIGN_FRAME, signPlace } from '../script/sign-atlas.ts';

export const BOOK_PARTS = ['cover', 'spine', 'block', 'leaf'] as const;
export type BookPart = (typeof BOOK_PARTS)[number];
export const BOOK_FACES = ['toReader', 'fromReader', 'outward', 'up', 'down', 'inward'] as const;
export type BookFace = (typeof BOOK_FACES)[number];

export const BOOK_VERTEX_FLOATS = 6;
export const PAGE_VERTEX_FLOATS = 4;
export const RISING_FLOATS = 6;
export const BOOK_MESH = { along: 18, fan: 4, rising: 16, widestStrip: 0.045 } as const;

type Share = (first: number, second: number) => readonly [along: number, up: number, deep: number];

const HALVES = [1, -1] as const;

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
  const { along, fan } = BOOK_MESH;
  return [
    ...sheet('block', half, 'toReader', along, 1, (s, v) => [s, v, 1]),
    ...sheet('block', half, 'outward', fan, 1, (q, v) => [1, v, q]),
    ...sheet('block', half, 'up', along, fan, (s, q) => [s, 1, q]),
    ...sheet('block', half, 'down', along, fan, (s, q) => [s, 0, q]),
  ];
}

export function bookBody(): { readonly vertices: Float32Array<ArrayBuffer>; readonly still: number; readonly leaf: number } {
  const still = [...HALVES.flatMap((half) => [...boxed('cover', half), ...pageBlock(half)]), ...boxed('spine', 1)];
  const leaf = sheet('leaf', 1, 'toReader', BOOK_MESH.along, 1, (s, v) => [s, v, 1]);
  return { vertices: new Float32Array([...still, ...leaf]), still: still.length / BOOK_VERTEX_FLOATS, leaf: leaf.length / BOOK_VERTEX_FLOATS };
}

export interface PageRun {
  readonly first: number;
  readonly count: number;
}

export function pageText(pages: readonly (readonly PageSign[])[]): { readonly vertices: Float32Array<ArrayBuffer>; readonly runs: readonly PageRun[] } {
  const laid = pages.map((page) => page.flatMap(({ sign, x, y, size: letter }) => {
    const { left, right, top, bottom } = signPlace(sign);
    const wide = (SCRIPT[sign]!.width + 2 * SIGN_FRAME.aside) * letter;
    const from = x - SIGN_FRAME.aside * letter;
    const across = Math.ceil(wide / BOOK_MESH.widestStrip);
    const corner = (share: number, up: number): readonly number[] => [(from + wide * share) / BOOK.page.wide, (y + (up ? SIGN_FRAME.top : SIGN_FRAME.bottom) * letter) / BOOK.page.tall, left + (right - left) * share, up ? top : bottom];
    return Array.from({ length: across }, (_, index) => [index / across, (index + 1) / across] as const).flatMap(([a, b]) => [...corner(a, 0), ...corner(b, 0), ...corner(b, 1), ...corner(a, 0), ...corner(b, 1), ...corner(a, 1)]);
  }));
  let first = 0;
  const runs = laid.map(({ length }): PageRun => {
    const run = { first, count: length / PAGE_VERTEX_FLOATS };
    first += run.count;
    return run;
  });
  return { vertices: new Float32Array(laid.flat()), runs };
}

export function risingSigns(): Float32Array<ArrayBuffer> {
  const letters = Object.keys(SCRIPT).slice(0, 26);
  return new Float32Array(Array.from({ length: BOOK_MESH.rising }, (_, index) => {
    const sign = letters[(index * 11 + 3) % letters.length]!;
    const { left, top, right, bottom } = signPlace(sign);
    return [left, top, right, bottom, (SCRIPT[sign]!.width + 2 * SIGN_FRAME.aside) / (SIGN_FRAME.top - SIGN_FRAME.bottom), index / BOOK_MESH.rising];
  }).flat());
}
