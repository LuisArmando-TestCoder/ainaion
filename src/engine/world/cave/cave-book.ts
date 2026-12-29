/** @central The floating book: where it hovers at the end of the farthest white hall, how large it is, and how its text falls onto pages. Every chapter opens with one great sign on a left page and its title on the right; the sign of the first chapter is the last page, because the leaves go round and it lies beside the first. `pagesOf` lays the same lines on the same pages in either lettering, so one can turn into the other where it stands, and `heldPages` says which of them are held by who has only some of the chapters: bound in the book a chapter is there in full, and without covers it is the one page that was found, its sign beside the beginning of its text. BOOK holds the measures in metres; what it says is BOOK_CHAPTERS in script/book-text.ts. */
import { KNITTED, type Lettering, signOf, SIGNS, WOVEN } from '../script/lettering.ts';
import { BOOK_CHAPTERS, type Chapter } from '../script/book-text.ts';
import { brokenAt, typeset } from '../script/typeset.ts';
import type { Spot } from './cave-plan.ts';
import type { CaveShape } from './cave-shape.ts';
import { FAR_HALL } from './gallery-plan.ts';

export const BOOK = {
  page: { wide: 0.52, tall: 0.72 },
  thick: 0.042,
  cover: 0.012,
  overhang: 0.014,
  hovers: 1.32,
  fromWall: 6,
  clear: 3,
  blocks: { radius: 0.6, height: 3 },
  shadow: 1.1,
  text: { letter: 0.026, knitted: 0.8, title: 1.2, side: 0.048, top: 0.062, bottom: 0.05 },
  opening: 0.36,
} as const;

export interface PageSign {
  readonly sign: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export function bookHome({ plan: { gallery: [x, floor, z] } }: Pick<CaveShape, 'plan'>): Spot {
  return [x, floor + BOOK.hovers, z + FAR_HALL.to - BOOK.fromWall];
}

interface Line {
  readonly text: string;
  readonly isTitle: boolean;
}

function linesOf({ title, paragraphs }: Chapter, widest: number): readonly Line[] {
  const titled = brokenAt(WOVEN, title, widest / BOOK.text.title).map((text) => ({ text, isTitle: true }));
  const told = paragraphs.flatMap((paragraph) => brokenAt(WOVEN, paragraph, widest)).map((text) => ({ text, isTitle: false }));
  return [...titled, { text: '', isTitle: false }, ...told];
}

const sizeOf = ({ isTitle }: Line): number => BOOK.text.letter * (isTitle ? BOOK.text.title : 1);

function sheetsOf(lines: readonly Line[]): readonly (readonly Line[])[] {
  const room = BOOK.page.tall - BOOK.text.top - BOOK.text.bottom;
  let filled = Infinity;
  return lines.reduce<Line[][]>((sheets, line) => {
    const tall = sizeOf(line) * WOVEN.line;
    if (filled + tall > room) {
      sheets.push([]);
      filled = 0;
    }
    sheets.at(-1)!.push(line);
    filled += tall;
    return sheets;
  }, []);
}

function laidOut(lines: readonly Line[], lettering: Lettering): readonly PageSign[] {
  const { page, text: { side, top, knitted } } = BOOK;
  const share = lettering === KNITTED ? knitted : 1;
  let under = page.tall - top;
  return lines.flatMap((line) => {
    const size = sizeOf(line) * share;
    const { signs, width } = typeset(lettering, [line.text]);
    const from = line.isTitle ? (page.wide - width * size) / 2 : side;
    const y = under - WOVEN.top * sizeOf(line);
    under -= WOVEN.line * sizeOf(line);
    return signs.map(({ sign, x }): PageSign => ({ sign, x: from + x * size, y, size }));
  });
}

type Page = readonly PageSign[];

function openingPage({ opensWith }: Chapter): Page {
  const { page, opening: size } = BOOK;
  const sign = signOf(KNITTED, opensWith);
  return [{ sign, x: (page.wide - SIGNS[sign]!.width * size) / 2, y: (page.tall - size) / 2, size }];
}

function toldLines(chapter: Chapter): readonly (readonly Line[])[] {
  const { page, text: { letter, side } } = BOOK;
  const told = sheetsOf(linesOf(chapter, (page.wide - 2 * side) / letter));
  return told.length % 2 === 0 ? [...told, []] : told;
}

export function pagesOf(chapters: readonly Chapter[], lettering: Lettering = WOVEN): readonly Page[] {
  return chapters.flatMap((chapter, index) => [...toldLines(chapter).map((lines) => laidOut(lines, lettering)), openingPage(chapters[(index + 1) % chapters.length]!)]);
}

interface Told {
  readonly sign: string;
  readonly pages: readonly number[];
  readonly opening: number;
}

let toldInFull: readonly Told[] | undefined;

function wholeBook(): readonly Told[] {
  if (toldInFull) return toldInFull;
  const lengths = BOOK_CHAPTERS.map((chapter) => toldLines(chapter).length + 1);
  const starts = lengths.map((_, index) => lengths.slice(0, index).reduce((sum, length) => sum + length, 0));
  const pages = lengths.reduce((sum, length) => sum + length, 0);
  toldInFull = BOOK_CHAPTERS.map(({ opensWith }, index) => ({ sign: opensWith, pages: Array.from({ length: lengths[index]! - 1 }, (_, page) => starts[index]! + page), opening: (starts[index]! + pages - 1) % pages }));
  return toldInFull;
}

export interface HeldChapters {
  readonly chapters: readonly string[];
  readonly isBound: boolean;
}

export function heldPages({ chapters, isBound }: HeldChapters): readonly number[] {
  const held = wholeBook().filter(({ sign }) => chapters.includes(sign));
  return held.flatMap(({ pages }, index) => [...(isBound ? pages : pages.slice(0, 1)), held[(index + 1) % held.length]!.opening]);
}

export const heldSheets = (held: HeldChapters): number => heldPages(held).length / 2;
export const sheetOf = (chapter: string, held: HeldChapters): number => heldPages(held).indexOf(wholeBook().find(({ sign }) => sign === chapter)!.pages[0]!) / 2;

export const isInBook = ([x, , z]: Spot, home: Spot): boolean => Math.hypot(x - home[0], z - home[2]) < BOOK.blocks.radius;
