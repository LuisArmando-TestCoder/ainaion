/** @central The floating book: where it hovers in the last cave, how large it is, and how its text falls onto pages. Every chapter opens with one great sign on a left page and its title on the right; the sign of the first chapter is the last page, because the leaves go round and it lies beside the first. BOOK holds the measures in metres; what it says is BOOK_CHAPTERS in script/book-text.ts. */
import { KNITTED, signOf, SIGNS, WOVEN } from '../script/lettering.ts';
import type { Chapter } from '../script/book-text.ts';
import { brokenAt, typeset } from '../script/typeset.ts';
import type { CaveFloor } from './cave-floor.ts';
import type { Spot } from './cave-plan.ts';
import type { CaveShape } from './cave-shape.ts';

export const BOOK = {
  page: { wide: 0.52, tall: 0.72 },
  thick: 0.042,
  cover: 0.012,
  overhang: 0.014,
  hovers: 1.32,
  clear: 3,
  blocks: { radius: 0.5, height: 3 },
  shadow: 1.1,
  sheets: 12,
  text: { letter: 0.026, title: 1.2, side: 0.048, top: 0.062, bottom: 0.05 },
  opening: 0.36,
} as const;

export interface PageSign {
  readonly sign: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export function bookHome({ plan, column }: CaveShape): Spot {
  const [x, y, z] = plan.places.at(-1)!.at;
  return [x, (column(x, z)?.floor ?? y) + BOOK.hovers, z];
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

function laidOut(lines: readonly Line[]): readonly PageSign[] {
  const { page, text: { side, top } } = BOOK;
  let under = page.tall - top;
  return lines.flatMap((line) => {
    const size = sizeOf(line);
    const { signs, width } = typeset(WOVEN, [line.text]);
    const from = line.isTitle ? (page.wide - width * size) / 2 : side;
    const y = under - WOVEN.top * size;
    under -= WOVEN.line * size;
    return signs.map(({ sign, x }): PageSign => ({ sign, x: from + x * size, y, size }));
  });
}

type Page = readonly PageSign[];

function openingPage({ opensWith }: Chapter): Page {
  const { page, opening: size } = BOOK;
  const sign = signOf(KNITTED, opensWith);
  return [{ sign, x: (page.wide - SIGNS[sign]!.width * size) / 2, y: (page.tall - size) / 2, size }];
}

function toldPages(chapter: Chapter): readonly Page[] {
  const { page, text: { letter, side } } = BOOK;
  const told = sheetsOf(linesOf(chapter, (page.wide - 2 * side) / letter)).map(laidOut);
  return told.length % 2 === 0 ? [...told, []] : told;
}

export function pagesOf(chapters: readonly Chapter[]): readonly Page[] {
  return chapters.flatMap((chapter, index) => [...toldPages(chapter), openingPage(chapters[(index + 1) % chapters.length]!)]);
}

export const isClearOfBook = ([x, , z]: Spot, home: Spot): boolean => Math.hypot(x - home[0], z - home[2]) > BOOK.clear;

export function standAroundBook(floor: CaveFloor, home: Spot, cell: number): void {
  const { radius, height } = BOOK.blocks;
  const reach = Math.ceil(radius / cell);
  const [column, row] = [Math.round((home[0] - floor.left) / cell), Math.round((home[2] - floor.near) / cell)];
  for (let down = row - reach; down <= row + reach; down++) {
    for (let across = column - reach; across <= column + reach; across++) {
      if (Math.hypot(across - column, down - row) * cell > radius) continue;
      const slot = down * floor.across + across;
      floor.floors[slot] = Math.max(floor.floors[slot]!, home[1] - BOOK.hovers + height);
    }
  }
}
