import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leavesInOrder } from '../src/engine/gpu/book-drawer.ts';
import { pagesShown } from '../src/engine/gpu/book-drawer.ts';
import { floatingBook } from '../src/engine/gpu/floating-book-drawer.ts';
import { TEXT_LIES } from '../src/engine/gpu/shaders/book-shape.wgsl.ts';
import { createFloatingBook } from '../src/engine/life/index.ts';
import { BOOK_VERTEX_FLOATS, bookBody, PAGE_VERTEX_FLOATS, pageText } from '../src/engine/mesh/cave/book-mesh.ts';
import { bentPaper, BOOK, BOOK_CHAPTERS, BOOK_NUMBERS, bookNumbers, CHAPTER_SIGNS, heldPages, heldSheets, KNITTED, packedChapters, PAPER_FLOATS, PAPER_NUMBERS, sheetOf, signOf, SIGNS, unpackedChapters, type Curve, CURVE_FLOATS, type EdgeWay, leavesBent, PAGE_BEND, PAGE_KNOTS, pagePoint, pagesOf, plainSpread, spreadPaper, topCurve } from '../src/engine/world/index.ts';

type Point = readonly [number, number];
const EDGES: readonly EdgeWay[] = ['trails', 'leads'];
const pointsOf = (curve: Curve, half = 1): readonly Point[] => PAGE_KNOTS.map((_, knot) => [half * curve[knot * CURVE_FLOATS]!, curve[knot * CURVE_FLOATS + 1]!]);
const beyond = (share: number): number => PAGE_KNOTS.findIndex((knot) => knot >= share);

function toPiece([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const [dx, dy] = [bx - ax, by - ay];
  const share = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - share * dx, y - ay - share * dy);
}

const nearest = (points: readonly Point[], line: readonly Point[]): number => Math.min(...points.flatMap((point) => line.slice(1).map((end, index) => toPiece(point, line[index]!, end))));

function crosses(a: readonly Point[], b: readonly Point[]): boolean {
  const side = ([ax, ay]: Point, [bx, by]: Point, [x, y]: Point): number => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  return a.slice(1).some((to, i) => b.slice(1).some((until, j) => side(a[i]!, to, b[j]!) * side(a[i]!, to, until) < -1e-14 && side(b[j]!, until, a[i]!) * side(b[j]!, until, to) < -1e-14));
}

const FROM = beyond(PAGE_BEND.partsBy);

test('no leaf in flight cuts through another or through the pages at rest, and each keeps a hair of air', () => {
  const blocks = [1, -1].map((half) => pointsOf(topCurve(1), half));
  for (const edge of EDGES) for (let first = 0; first <= 1; first += 0.05) for (const behind of [[], [0.16], [0.16, 0.32]]) {
    const leaves = [0, ...behind].map((late) => ({ flown: Math.max(0, first - late), edge }));
    const sheets = [...leavesBent(leaves, 1).map((curve) => pointsOf(curve)), ...blocks];
    sheets.forEach((sheet, a) => sheets.slice(a + 1).forEach((other, b) => {
      if (a >= leaves.length) return;
      assert.ok(!crosses(sheet.slice(1), other.slice(1)), `sheets ${a} and ${a + 1 + b} cross at ${first} ${edge}`);
      assert.ok(nearest(sheet.slice(FROM), other) > PAGE_BEND.apart * 0.8, `sheets ${a} and ${a + 1 + b} touch at ${first} ${edge}`);
    }));
  }
});

test('in a whole evening with the floating book its leaves never touch', () => {
  const book = createFloatingBook([0, 1.3, 0], 7);
  for (let step = 0; step < 60 * 60; step++) {
    book.step([2, 1, 0], 1 / 60);
    const { leaves, open } = floatingBook(book.row());
    const sheets = leavesBent(leaves, open).map((curve) => pointsOf(curve));
    sheets.forEach((sheet, index) => sheets.slice(index + 1).forEach((other) => assert.ok(nearest(sheet.slice(FROM), other) > PAGE_BEND.apart * 0.7, `leaves touch in step ${step}`)));
  }
});

test('the paper is cut where the curve is known, so what is drawn and what a finger follows are one', () => {
  const { vertices, still, leaf } = bookBody();
  const shares = new Set(Array.from({ length: leaf }, (_, corner) => vertices[(still + corner) * BOOK_VERTEX_FLOATS]!));
  assert.deepEqual([...shares].sort((a, b) => a - b), [...new Float32Array(PAGE_KNOTS)]);
});

test('no piece of text spans a bend of its page, so ink never sinks into the paper', () => {
  const { vertices, runs } = pageText(pagesOf(BOOK_CHAPTERS));
  runs.forEach(({ first, count }, page) => {
    for (let corner = first; corner < first + count; corner += 3) {
      const on = [0, 1, 2].map((each) => vertices[(corner + each) * PAGE_VERTEX_FLOATS]!).map((share) => (page % 2 ? 1 - share : share));
      const [least, most] = [Math.min(...on), Math.max(...on)];
      assert.ok(!PAGE_KNOTS.some((knot) => knot > least + 1e-5 && knot < most - 1e-5), `page ${page} has text over a bend`);
    }
  });
  assert.ok(TEXT_LIES.above > 0 && TEXT_LIES.above < PAGE_BEND.apart);
});

test('leaves are painted from the lowest to the highest on either side', () => {
  const order = (...flown: readonly number[]): readonly number[] => leavesInOrder(flown.map((each) => ({ flown: each, edge: 'trails' })));
  assert.deepEqual(order(0.3, 0.2, 0.1), [2, 1, 0]);
  assert.deepEqual(order(0.9, 0.8, 0.7), [0, 1, 2]);
  assert.deepEqual(order(0.8, 0.4, 0.2), [2, 1, 0]);
});

test('the picture is told of every bend, and a place on a page lies on it', () => {
  const book = { turn: [0, 0, 0, 1], at: [0, 0, 0], scale: 1, open: 1, sheet: 0, leaves: [{ flown: 0.4, edge: 'leads' }], shown: 1, shaded: 0, chapters: ['i'], isBound: true, translated: 1 } as const;
  const curve = leavesBent(book.leaves, 1)[0]!;
  const [paper, spread] = [new Float32Array(PAPER_FLOATS).fill(0.01), plainSpread(0.2).map((metres) => metres + 0.01)];
  const plain = bookNumbers(book).length;
  for (const [name, told, bends] of [['a leaf that a hand holds', bookNumbers({ ...book, paper }), [bentPaper(curve, paper)]], ['a loose double page', bookNumbers({ ...book, spread }), spreadPaper(spread)]] as const) {
    assert.equal(told.length, plain + bends.length * PAPER_NUMBERS, `${name} tells of more or less paper than it has`);
    assert.ok(told.length <= BOOK_NUMBERS, `${name} does not fit where the picture keeps its book`);
    bends.forEach((bend, which) => assert.deepEqual(told.subarray(plain + which * PAPER_NUMBERS, plain + (which + 1) * PAPER_NUMBERS), bend, `a bend of ${name} is lost`));
  }
  for (const share of [0.03, 0.4, 0.97]) {
    const { out, high } = pagePoint(curve, share);
    assert.ok(nearest([[out, high]], pointsOf(curve)) < 1e-6);
  }
  const end = pagePoint(curve, 1);
  assert.ok(Math.hypot(end.out, end.high) < BOOK.page.wide);
});

test('the knitted signs stand on the same pages and lines as the words they turn into, and none leaves its page', () => {
  const [woven, knitted] = [pagesOf(BOOK_CHAPTERS), pagesOf(BOOK_CHAPTERS, KNITTED)];
  assert.equal(knitted.length, woven.length);
  knitted.forEach((page, index) => {
    assert.equal(page.length, woven[index]!.length);
    page.forEach(({ sign, x, y, size }, place) => {
      assert.equal(sign.at(-1), woven[index]![place]!.sign.at(-1));
      assert.ok(Math.abs(y - woven[index]![place]!.y) < BOOK.text.letter * 0.5);
      assert.ok(x > 0.02 && x + SIGNS[sign]!.width * size < BOOK.page.wide - 0.02, `page ${index} runs over its edge`);
    });
  });
});

test('a book with some of the chapters opens each beside its own sign, and has no gap where others are missing', () => {
  const whole = pagesOf(BOOK_CHAPTERS);
  for (const chapters of [['o'], ['i', 'm'], ['i', 'm', 'u', 'o'], BOOK_CHAPTERS.map(({ opensWith }) => opensWith)]) {
    const pages = heldPages({ chapters, isBound: true });
    assert.equal(pages.length % 2, 0);
    assert.equal(new Set(pages).size, pages.length);
    for (const chapter of chapters) {
      const first = 2 * sheetOf(chapter, { chapters, isBound: true });
      assert.deepEqual(whole[pages.at(first - 1)!]!.map(({ sign }) => sign), [signOf(KNITTED, chapter)]);
    }
  }
});

test('a page without the book is only the sheet that was found, and nothing holds more than what was gathered', () => {
  const whole = pagesOf(BOOK_CHAPTERS);
  for (const chapter of CHAPTER_SIGNS) {
    const alone = heldPages({ chapters: [chapter], isBound: false });
    assert.deepEqual([alone.length, sheetOf(chapter, { chapters: [chapter], isBound: false })], [2, 0]);
    assert.deepEqual(whole[alone[1]!]!.map(({ sign }) => sign), [signOf(KNITTED, chapter)]);
    const own = pagesOf([BOOK_CHAPTERS.find(({ opensWith }) => opensWith === chapter)!]);
    assert.deepEqual(heldPages({ chapters: [chapter], isBound: true }).map((page) => whole[page]), own);
  }
  assert.equal(heldSheets({ chapters: ['o', 'u', 'i'], isBound: false }), 3);
  assert.deepEqual([heldPages({ chapters: [], isBound: true }), pagesShown(2, 1, 0)], [[], []]);
});

test('the book holds the chapters O wrote and no others', () => {
  assert.deepEqual([...CHAPTER_SIGNS].sort(), [...'abcefghijklmnopqrstuvwxyz']);
});

test('which chapters a book holds survives the row of numbers it travels in', () => {
  for (const chapters of [[], ['a'], ['m', 'n', 'z'], [...CHAPTER_SIGNS].sort()]) assert.deepEqual(unpackedChapters(...packedChapters(chapters)), chapters);
});
