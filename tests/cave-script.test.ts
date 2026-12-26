import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/index.ts';
import { loadCavePatiently, WRITING_VERTEX_FLOATS } from '../src/engine/mesh/index.ts';
import { LETTER_TOP, BELOW_LINE, BOOK, BOOK_CHAPTERS, brokenInto, canWrite, CHAMBERS, crossingsOf, LATIN, inkField, MARKS, pagesOf, planCave, SCRIPT, shapeCave, spotIn, textWidth, typeset, WALL_MESSAGES, WRITTEN_CHAMBER, writeOnWalls } from '../src/engine/world/index.ts';

const shape = shapeCave(planCave());
const signs = writeOnWalls(shape);
const hall = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === WRITTEN_CHAMBER)!;

const picture = (sign: string): string => {
  const paint = inkField(SCRIPT[sign]!);
  return Array.from({ length: 40 * 48 }, (_, at) => (paint([(at % 40) / 32, LETTER_TOP - Math.floor(at / 40) / 30]) < 0 ? '1' : '0')).join('');
};

test('the alphabet has a sign of its own for every Latin letter and every mark', () => {
  const all = [...LATIN, ...MARKS];
  assert.equal(LATIN.length, 26);
  assert.ok(all.every((sign) => sign in SCRIPT));
  assert.equal(new Set(all.map(picture)).size, all.length);
});

test('every sign has paint, and none of it leaves the frame of its sign', () => {
  for (const [sign, { width, strands, gems }] of Object.entries(SCRIPT)) {
    const paint = inkField(SCRIPT[sign]!);
    assert.ok(picture(sign).includes('1'), `${sign} is empty`);
    for (let share = 0; share <= 1; share += 0.02) {
      const y = -BELOW_LINE - 0.06 + share * (LETTER_TOP + BELOW_LINE + 0.15);
      assert.ok(paint([-0.15, y]) > 0 && paint([width + 0.15, y]) > 0, `${sign} is cut off at a side`);
      const x = -0.15 + share * (width + 0.3);
      assert.ok(paint([x, -BELOW_LINE - 0.06]) > 0 && paint([x, LETTER_TOP + 0.09]) > 0, `${sign} is cut off at top or bottom`);
    }
    assert.ok(strands.length + gems.length > 0);
  }
});

test('along every ribbon of an emblem one crossing goes over and the next goes under', () => {
  for (const sign of ['◆', '◎', '❖']) {
    const { strands } = SCRIPT[sign]!;
    const passes = crossingsOf(strands).flatMap(({ over, under, along, beneath }) => [{ strand: over, along, isOver: true }, { strand: under, along: beneath, isOver: false }]);
    strands.forEach((_, strand) => {
      const own = passes.filter((pass) => pass.strand === strand).sort((a, b) => a.along - b.along);
      own.slice(1).forEach((pass, index) => assert.notEqual(pass.isOver, own[index]!.isOver, `${sign} breaks its weave`));
    });
  }
});

test('lines break only between words and lose none', () => {
  for (const message of WALL_MESSAGES) {
    for (const most of [1, 2, 3]) {
      const lines = brokenInto(message, most);
      assert.equal(lines.join(' '), message);
      assert.ok(lines.length <= most || lines.length === message.split(' ').length);
    }
  }
});

test('all five messages stand whole on the walls of the pink hall, readable from inside it', () => {
  for (const message of WALL_MESSAGES) {
    const own = signs.filter((sign) => sign.message === message);
    assert.equal(own.length, [...message].filter((sign) => sign !== ' ').length, message);
    assert.ok(own[0]!.size > 0.7, `"${message}" is written too small`);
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
    const isBesides = Math.hypot(dx, dz) > ((SCRIPT[one.sign]!.width * one.size + SCRIPT[other.sign]!.width * other.size) / 2) * 0.97;
    assert.ok(isBesides || Math.abs(dy) > Math.min(one.size, other.size) * 1.2, `${one.sign} of "${one.message}" and ${other.sign} of "${other.message}" overlap`);
  }));
});

test('the paint lies on the drawn rock and is drawn in few pieces', () => {
  const { writing, bookShadow } = hurried(loadCavePatiently());
  assert.equal(writing.runs.length, new Set(signs.map(({ message }) => message)).size);
  assert.ok(writing.vertices.length / WRITING_VERTEX_FLOATS / 3 < 9000);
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
  assert.ok(canWrite(told), 'the book says something the alphabet cannot write');
  assert.equal(pages.flat().map(({ sign }) => sign).join(''), told.toLowerCase().replaceAll(' ', '') + BOOK.frontispiece.sign);
  assert.equal(pages.length % 2, 0, 'the frontispiece must lie beside the first page');
  for (const { sign, x, y, size } of pages.flat()) {
    assert.ok(x > 0.04 && x + SCRIPT[sign]!.width * size < BOOK.page.wide - 0.04, `${sign} leaves the page at ${x}`);
    assert.ok(y > 0.03 && y + LETTER_TOP * size < BOOK.page.tall - 0.03, `${sign} leaves the page at height ${y}`);
  }
});

test('a letter the alphabet does not know is refused, not left out', () => {
  assert.throws(() => typeset(['ĉu']));
  assert.ok(textWidth('stellas') > textWidth('stella'));
});
