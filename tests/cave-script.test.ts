import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/index.ts';
import { loadCavePatiently, signFrame, WRITING_VERTEX_FLOATS } from '../src/engine/mesh/index.ts';
import { BOOK, BOOK_CHAPTERS, brokenInto, canWrite, CHAMBERS, EMBLEM, KNITTED, KNITTED_SIGNS, LATIN, knitField, MARKS, pagesOf, planCave, shapeCave, SIGNS, signOf, spotIn, textWidth, typeset, WALL_MESSAGES, WOVEN, WRITTEN_CHAMBER, writeOnWalls } from '../src/engine/world/index.ts';

const shape = shapeCave(planCave());
const signs = writeOnWalls(shape);
const hall = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === WRITTEN_CHAMBER)!;

const letterOf = (sign: string): string => sign.at(-1)!;
const picture = (sign: string): string => {
  const paint = SIGNS[sign]!.field();
  return Array.from({ length: 40 * 48 }, (_, at) => (paint((at % 40) / 32, 1.02 - Math.floor(at / 40) / 38) < 0 ? '1' : '0')).join('');
};

test('both letterings have a sign of its own for every Latin letter and every mark', () => {
  const all = [KNITTED, WOVEN].flatMap((lettering) => [...LATIN, ...MARKS].map((letter) => signOf(lettering, letter)));
  assert.equal(LATIN.length, 26);
  assert.ok(all.every((sign) => sign in SIGNS));
  assert.equal(new Set(all.map(picture)).size, all.length);
});

const READING = { rows: 24, columns: 30, closesGaps: 0.026 } as const;
const inkAtReadingSize = (letter: string): readonly boolean[] => {
  const paint = SIGNS[signOf(WOVEN, letter)]!.field();
  const { rows, columns, closesGaps } = READING;
  return Array.from({ length: rows * columns }, (_, at) => paint(((at % columns) + 0.5) / rows, WOVEN.top * (1 - (Math.floor(at / columns) + 0.5) / rows)) < closesGaps);
};

test('no two letters of the book can be taken for each other at reading size', () => {
  const LEAST_APART = 0.2;
  const inks = [...LATIN].map((letter) => ({ letter, ink: inkAtReadingSize(letter) }));
  inks.forEach((one, index) => inks.slice(index + 1).forEach((other) => {
    const either = one.ink.filter((isInk, at) => isInk || other.ink[at]).length;
    const apart = one.ink.filter((isInk, at) => isInk !== other.ink[at]).length / either;
    assert.ok(apart > LEAST_APART, `${one.letter} and ${other.letter} differ in only ${(apart * 100).toFixed(0)}% of their ink`);
  }));
});

test('no sign has paint outside its frame, so none is cut off', () => {
  for (const sign of Object.keys(SIGNS)) {
    const paint = SIGNS[sign]!.field();
    const { top, bottom, aside, wide } = signFrame(sign);
    assert.ok(picture(sign).includes('1'), `${sign} is empty`);
    for (let share = 0; share <= 1; share += 0.02) {
      const [x, y] = [-aside + share * wide, bottom + share * (top - bottom)];
      assert.ok(paint(-aside, y) > 0 && paint(wide - aside, y) > 0 && paint(x, bottom) > 0 && paint(x, top) > 0, `${sign} is cut off`);
    }
  }
});

test('the walls and the sign that fills a page are knitted, and the text of the book is woven', () => {
  const pages = pagesOf(BOOK_CHAPTERS);
  assert.ok(signs.every(({ sign }) => SIGNS[sign]!.lettering === KNITTED));
  assert.equal(SIGNS[EMBLEM]!.lettering, KNITTED);
  for (const { sign, size } of pages.flat()) assert.equal(SIGNS[sign]!.lettering, size === BOOK.opening ? KNITTED : WOVEN);
});

test('the font is free to use, and its licence travels with it', () => {
  assert.match(readFileSync('assets/yarndings/OFL.txt', 'utf8'), /SIL Open Font License, Version 1\.1/);
});

test('the wool of a sign lies exactly on its stitches and inside its frame', () => {
  for (const [name, sign] of Object.entries(KNITTED_SIGNS)) {
    const wool = knitField(sign);
    sign.rows.forEach((row, down) => {
      for (let across = 0; across < 20; across++) {
        const isKnitted = ((row >> (19 - across)) & 1) === 1;
        assert.equal(wool((across + 0.5) / 20, 1 - (down + 0.5) / 20) < 0, isKnitted, `${name} at ${across}, ${down}`);
        assert.ok(!isKnitted || (across + 1) / 20 <= sign.width, `${name} is wider than it says`);
      }
    });
    assert.ok(wool(-0.02, 0.5) > 0 && wool(sign.width + 0.02, 0.5) > 0 && wool(0.5, 1.02) > 0 && wool(0.5, -0.02) > 0);
  }
});

test('nothing written is a plain cross: no capital is used', () => {
  const capitals = Object.keys(KNITTED_SIGNS).filter((sign) => sign !== sign.toLowerCase());
  assert.deepEqual(capitals, []);
});

test('lines break only between words and lose none', () => {
  for (const message of WALL_MESSAGES) {
    for (const most of [1, 2, 3]) {
      const lines = brokenInto(KNITTED, message, most);
      assert.equal(lines.join(' '), message);
      assert.ok(lines.length <= most || lines.length === message.split(' ').length);
    }
  }
});

test('all five messages stand whole on the walls of the pink hall, readable from inside it', () => {
  for (const message of WALL_MESSAGES) {
    const own = signs.filter((sign) => sign.message === message);
    assert.equal(own.length, [...message].filter((sign) => sign !== ' ').length, message);
    assert.ok(own[0]!.size > 0.6, `"${message}" is written too small`);
    for (const { at, across, out, size } of own) {
      const inside = [spotIn(hall, 0, 0)[0] - at[0], spotIn(hall, 0, 0)[2] - at[2]] as const;
      assert.ok(inside[0] * out[0] + inside[1] * out[2] > 0, 'a sign turns its back to the hall');
      assert.ok(Math.abs(across[0] * out[0] + across[2] * out[2]) < 1e-6 && across[0] * out[2] - across[2] * out[0] > 0, 'a sign is mirrored');
      const behind = shape.column(at[0] - out[0], at[2] - out[2]);
      assert.ok(!behind || shape.rock(behind, at[1] + size / 2) > 0, 'a sign hangs in the air');
    }
  }
});

test('no sign stands on another', () => {
  signs.forEach((one, index) => signs.slice(index + 1).forEach((other) => {
    const [dx, dy, dz] = [other.at[0] - one.at[0], other.at[1] - one.at[1], other.at[2] - one.at[2]];
    const isBesides = Math.hypot(dx, dz) > ((SIGNS[one.sign]!.width * one.size + SIGNS[other.sign]!.width * other.size) / 2) * 0.97;
    assert.ok(isBesides || Math.abs(dy) > Math.min(one.size, other.size) * 1.2, `${one.sign} of "${one.message}" and ${other.sign} of "${other.message}" overlap`);
  }));
});

test('the messages stand well apart, and neighbours on a wall hang at different heights', () => {
  const blocks = WALL_MESSAGES.map((message) => {
    const own = signs.filter((sign) => sign.message === message);
    const feet = own.map(({ at }) => at[1]);
    return { message, own, middle: (Math.min(...feet) + Math.max(...feet) + own[0]!.size) / 2 };
  });
  blocks.forEach((one, index) => blocks.slice(index + 1).forEach((other) => {
    const apart = Math.min(...one.own.flatMap((a) => other.own.map((b) => Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) - a.size)));
    assert.ok(apart > 2, `"${one.message}" and "${other.message}" are only ${apart.toFixed(1)} m apart`);
    assert.ok(apart > 12 || Math.abs(one.middle - other.middle) > 0.7, `"${one.message}" and "${other.message}" hang at one height`);
  }));
});

test('the paint lies on the drawn rock and is drawn in few pieces', () => {
  const { writing, bookShadow } = hurried(loadCavePatiently());
  assert.equal(writing.runs.length, new Set(signs.map(({ message }) => message)).size);
  assert.ok(writing.vertices.length / WRITING_VERTEX_FLOATS / 3 < 26000);
  assert.ok(writing.vertices.every(Number.isFinite) && bookShadow.length > 0);
  for (let at = 0; at < writing.vertices.length; at += WRITING_VERTEX_FLOATS * 101) {
    const [x, y, z] = writing.vertices.subarray(at, at + 3);
    const column = shape.column(x!, z!);
    assert.ok(!column || Math.abs(shape.rock(column, y!)) < 0.6, 'paint hangs away from the rock');
  }
});

test('the whole text of the book stands on its pages, in order and inside their frames', () => {
  const pages = pagesOf(BOOK_CHAPTERS);
  const told = BOOK_CHAPTERS.map(({ title, paragraphs }) => title + paragraphs.join('')).join('');
  assert.ok(canWrite(WOVEN, told), 'the book says something the alphabet cannot write');
  const woven = pages.flat().filter(({ sign }) => SIGNS[sign]!.lettering === WOVEN);
  assert.equal(woven.map(({ sign }) => letterOf(sign)).join('').replaceAll('-', ''), told.toLowerCase().replaceAll(/[ -]/g, ''));
  for (const { sign, x, y, size } of pages.flat()) {
    assert.ok(x > 0.04 && x + SIGNS[sign]!.width * size < BOOK.page.wide - 0.04, `${sign} leaves the page at ${x}`);
    assert.ok(y > 0.03 && y + SIGNS[sign]!.lettering.top * size < BOOK.page.tall - 0.03, `${sign} leaves the page at height ${y}`);
  }
});

test('every chapter opens with a great sign of its own on a left page, beside its title', () => {
  const pages = pagesOf(BOOK_CHAPTERS);
  assert.equal(pages.length % 2, 0);
  assert.equal(new Set(BOOK_CHAPTERS.map(({ opensWith }) => opensWith)).size, BOOK_CHAPTERS.length);
  for (const { opensWith, title } of BOOK_CHAPTERS) {
    const left = pages.findIndex((page) => page.length === 1 && page[0]!.sign === signOf(KNITTED, opensWith));
    assert.equal(left % 2, 1, `the sign of "${title}" is not on a left page`);
    const right = pages[(left + 1) % pages.length]!.map(({ sign }) => letterOf(sign)).join('');
    assert.ok(right.startsWith(title.toLowerCase().replaceAll(' ', '')), `the sign of "${title}" lies beside another text`);
  }
});

test('a letter the alphabet does not know is refused, not left out', () => {
  assert.throws(() => typeset(WOVEN, ['ĉu']));
  assert.ok(textWidth(WOVEN, 'stellas') > textWidth(WOVEN, 'stella'));
});
