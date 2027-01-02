/** @central Holds that every book of the world is as large as the one that is read: floating, in a hand, at the belt, open or shut on a table and in every row of every shelf, and that the shelves have the room for it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floatingBook } from '../src/engine/gpu/floating-book-drawer.ts';
import { BOOK_ROW } from '../src/engine/life/index.ts';
import { HOTEL_JOINERY } from '../src/engine/mesh/hotel/hotel-joinery.ts';
import { ROWED } from '../src/engine/mappings/geometry/index.ts';
import { readingPose, OPEN_BOOK, SHUT_BOOK } from '../src/engine/physics/index.ts';
import { hipPose } from '../src/engine/physics/book-in-hands.ts';
import { BOOK, OPEN_SIZE, SHUT_SIZE } from '../src/engine/world/index.ts';
import { bookcase, coffeeTable, mantelThings, nightstand } from '../src/engine/world/chalet/chalet-furniture.ts';
import { HOTEL_PIECES, HOTELS, roomIn } from '../src/engine/world/hotel/index.ts';
import { openBook, pileOfBooks } from '../src/engine/world/hotel/hotel-trinkets.ts';

const near = (one: number, other: number): boolean => Math.abs(one - other) < 1e-6;
const sameSize = (metres: readonly number[], size: readonly number[], name: string): void => assert.ok(metres.every((each, axis) => near(each, size[axis]!)), `${name} is ${metres.map((each) => each.toFixed(3)).join(' by ')} m`);
const sizeOfHull = ({ hull }: typeof SHUT_BOOK): readonly number[] => hull!.high.map((high, axis) => (high - hull!.low[axis]!) * BOOK.size);

test('the book floats, is carried and is read at one size', () => {
  const stance = { at: [0, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] } as const;
  for (const size of [floatingBook(new Float32Array(BOOK_ROW.floats)).scale, hipPose(stance).size, readingPose(stance).size]) assert.equal(size, BOOK.size);
  sameSize(sizeOfHull(SHUT_BOOK), [SHUT_SIZE.thick, SHUT_SIZE.tall, SHUT_SIZE.deep], 'the shut book');
  sameSize(sizeOfHull(OPEN_BOOK).slice(0, 2), [OPEN_SIZE.long, OPEN_SIZE.tall], 'the open book');
});

test('every book in the house by the lake has that size and room on its shelf', () => {
  for (const [wide, tall] of [[1.5, 1.6], [2.1, 1.55], [1.3, 0.92], [1, 2.3]] as const) {
    const rows = bookcase(wide, tall).solids.flatMap((solid) => (solid.shape === 'block' && solid.bound ? [solid] : []));
    assert.ok(rows.length > 10);
    rows.forEach(({ half: [deep, high, thick] }) => sameSize([thick * 2, high * 2, deep * 2], [SHUT_SIZE.thick, SHUT_SIZE.tall, SHUT_SIZE.deep], 'a book on a shelf'));
    const feet = [...new Set(rows.map(({ at, half }) => Number((at[1] - half[1]).toFixed(4))))].sort((one, other) => one - other);
    [...feet.slice(1), tall].forEach((over, nth) => assert.ok(over - feet[nth]! > SHUT_SIZE.tall + 0.03, 'a shelf is too low for its books'));
  }
  const laid = [coffeeTable(), nightstand(), mantelThings(2)].flatMap(({ things = [] }) => things).filter(({ name }) => name === 'book');
  laid.forEach(({ tall }) => assert.ok(near(tall, SHUT_SIZE.thick)));
});

test('every book in the hotels has that size and room on its shelf', () => {
  const room = roomIn(HOTELS[0]!.cells.find(({ kind }) => kind === 'room')!);
  const reach = ({ laid }: ReturnType<typeof openBook>): readonly number[] => {
    const { low, high } = laid[0]!.piece.stands[0]!;
    return high.map((each, axis) => each - low[axis]!).sort((one, other) => one - other);
  };
  const lies = [1, 1, 1] as const;
  sameSize(reach(openBook(room, lies)).slice(1), [OPEN_SIZE.tall, OPEN_SIZE.long], 'an open book');
  sameSize(reach(pileOfBooks(room.place, lies, ['quilt'])), [SHUT_SIZE.thick, SHUT_SIZE.deep, SHUT_SIZE.tall], 'a book on a table');
  const { wide, sways } = HOTEL_JOINERY.books;
  assert.ok(wide * (1 - sways) >= SHUT_SIZE.thick && sways < ROWED.sways, 'two books stand in each other');
  assert.ok(HOTEL_PIECES.shelf.pitch - HOTEL_PIECES.shelf.board > SHUT_SIZE.tall + 0.03);
});
