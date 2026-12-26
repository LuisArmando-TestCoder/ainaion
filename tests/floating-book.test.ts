import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOK_GLIDES } from '../src/app/book-play.ts';
import { createInBetween } from '../src/app/in-between.ts';
import { pagesShown } from '../src/engine/gpu/book-drawer.ts';
import { BOOK_ROW, BOOK_WAYS, createFloatingBook } from '../src/engine/life/index.ts';
import { pageText } from '../src/engine/mesh/index.ts';
import { EMBLEM } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const HOME = [0, 1.3, 0] as const;
const FAR = [0, 1, 40] as const;
const NEAR = [2, 1, 0] as const;
type Book = ReturnType<typeof createFloatingBook>;

const live = (book: Book, being: readonly [number, number, number], seconds: number, each: (row: Float32Array) => void = () => undefined): void => {
  for (let step = 0; step < seconds / STEP; step++) {
    book.step(being, STEP);
    each(book.row());
  }
};

test('the book sleeps closed, wakes when someone comes near and closes again when they leave', () => {
  const book = createFloatingBook(HOME, 7);
  live(book, FAR, 5);
  assert.ok(book.row()[BOOK_ROW.open]! < 0.01);
  live(book, NEAR, 5);
  assert.ok(book.row()[BOOK_ROW.open]! > 0.99);
  live(book, FAR, 8);
  assert.ok(book.row()[BOOK_ROW.open]! < 0.01);
});

test('the open book faces whoever stands before it', () => {
  const book = createFloatingBook(HOME, 7);
  live(book, NEAR, 5);
  const yaw = book.row()[BOOK_ROW.yaw]!;
  assert.ok(Math.cos(yaw - Math.PI / 2) > 0.999);
});

test('leaves fly over one after another, never jump, and every sheet that lands is counted', () => {
  const book = createFloatingBook(HOME, 7);
  let before: readonly number[] = [];
  let [landed, most] = [0, 0];
  live(book, NEAR, 120, (row) => {
    const [sheet, flying] = [row[BOOK_ROW.sheet]! + BOOK_WAYS.flurry, row[BOOK_ROW.flying]!];
    const now = [...Array.from({ length: sheet }, () => 1), ...row.subarray(BOOK_ROW.leaves, BOOK_ROW.leaves + flying)];
    now.forEach((share, leaf) => assert.ok(share >= (before[leaf] ?? 0) - 1e-6 && share - (before[leaf] ?? 0) < (STEP / BOOK_WAYS.leafSeconds) * 1.01, `leaf ${leaf} jumps from ${before[leaf]} to ${share}`));
    before = now;
    landed = sheet;
    most = Math.max(most, flying);
  });
  assert.equal(most, BOOK_WAYS.flurry);
  assert.ok(landed > 6);
});

test('waking the book again brings back the page that was open', () => {
  const book = createFloatingBook(HOME, 7);
  live(book, NEAR, 9);
  assert.equal(book.row()[BOOK_ROW.sheet], 0);
  live(book, NEAR, 22);
  live(book, FAR, 8);
  const left = book.row()[BOOK_ROW.sheet];
  live(book, NEAR, 6);
  assert.equal(book.row()[BOOK_ROW.sheet], left);
});

test('time can be turned back on the book', () => {
  const book = createFloatingBook(HOME, 7);
  live(book, NEAR, 2);
  const row = [...book.row()];
  const restore = book.keep();
  live(book, NEAR, 20);
  restore();
  assert.deepEqual([...book.row()], row);
});

test('a page is the same page before, while and after its sheet flies', () => {
  const pageOn = (sheet: number, shown: ReturnType<typeof pagesShown>): number => shown.find((each) => each.sheet === sheet)!.page;
  const [resting, flying, landed] = [pagesShown(3, 0, 24), pagesShown(3, 1, 24), pagesShown(4, 0, 24)];
  assert.equal(pageOn(0, resting), pageOn(2, flying));
  assert.equal(pageOn(5, flying), pageOn(1, landed));
  assert.equal(pageOn(0, flying), pageOn(0, landed));
  assert.equal(pageOn(1, resting), pageOn(1, flying));
  assert.ok(pagesShown(0, 3, 24).every(({ page }) => page >= 0 && page < 24));
});

test('a wide sign is laid in strips, so it follows the curve of the paper', () => {
  const strips = pageText([[{ sign: EMBLEM, x: 0.1, y: 0.2, size: 0.26 }]]).runs[0]!.count / 6;
  assert.ok(strips >= 6, `the emblem has only ${strips} strips`);
});

test('while a leaf lands between two steps the picture never shows it halfway to another leaf', () => {
  const glide = createInBetween(BOOK_ROW.floats, BOOK_GLIDES.floating);
  const row = (sheet: number, ...leaves: readonly number[]): Float32Array => {
    const numbers = new Float32Array(BOOK_ROW.floats);
    numbers.set([0, 1, 0, sheet * 0.1, 1, 0, sheet, leaves.length, ...leaves]);
    return numbers;
  };
  glide.mix(row(4, 0.99, 0.83), 1, 0, 1);
  const shown = glide.mix(row(5, 0.84), 1, 1 / 60, 0.5);
  assert.deepEqual([...shown.subarray(BOOK_ROW.sheet)], [...row(5, 0.84).subarray(BOOK_ROW.sheet)]);
  assert.ok(Math.abs(shown[BOOK_ROW.yaw]! - 0.45) < 1e-6);
});
