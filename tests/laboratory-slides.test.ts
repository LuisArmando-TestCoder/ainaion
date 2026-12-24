/** @central Nothing in the laboratory scrolls: whatever the pieces and the window, each piece lands whole inside a box, none lies over another, order is kept, and every slide has its number. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ATOM_PICKER, pickerShape, pickerSlides } from '../src/app/laboratory/atom-picker.ts';
import { roomFor } from '../src/app/laboratory/leaves.ts';
import { LOOK } from '../src/app/laboratory/look.ts';
import { type Box, type Piece, pour, type Room, rowsOf } from '../src/app/laboratory/pour.ts';
import { indexOfLeaf, leafAt, slidesIn } from '../src/app/slides.ts';
import { createRng } from '../src/engine/rng/index.ts';

const TRIES = 400;
const LANES = ['made', 'recipe', undefined] as const;

function anyCase(seed: number): { readonly pieces: readonly Piece[]; readonly room: Room } {
  const dice = createRng(seed);
  const upTo = (most: number): number => Math.floor(dice() * most);
  const columns = 1 + upTo(5);
  const tall = 200 + upTo(900);
  const boxes = Array.from({ length: columns }, (_, column): Box => ({ column, top: upTo(100), tall: upTo(tall - 100), ...(dice() < 0.5 && { lanes: ['made'] }) }));
  return { pieces: Array.from({ length: upTo(40) }, () => ({ tall: 1 + upTo(tall), lane: LANES[upTo(3)] })), room: { columns, tall, gap: upTo(20), first: dice() < 0.3 ? [] : boxes } };
}

test('every piece lands whole on some slide, in its own lane, and none lies over another', () => {
  for (let seed = 1; seed <= TRIES; seed++) {
    const { pieces, room } = anyCase(seed);
    const { spots, slides } = pour(pieces, room);
    const placed = spots.map((spot, index) => ({ ...spot, end: spot.top + pieces[index]!.tall, lane: pieces[index]!.lane }));
    for (const { slide, column, top, end, lane } of placed) {
      const box = slide === 0 && room.first.length ? room.first.find((each) => each.column === column)! : { top: 0, tall: room.tall, lanes: undefined };
      assert.ok(slide < slides && column < room.columns && top >= box.top && end <= box.top + box.tall, `seed ${seed}`);
      assert.ok(!lane || !box.lanes || box.lanes.includes(lane), `seed ${seed}`);
    }
    placed.forEach((a, index) => placed.slice(index + 1).forEach((b) => assert.ok(a.slide !== b.slide || a.column !== b.column || a.end <= b.top || b.end <= a.top, `seed ${seed}`)));
    for (const lane of LANES) {
      const order = placed.filter((each) => each.lane === lane).map(({ slide, column, top }) => slide * 1e6 + column * 1e4 + top);
      assert.deepEqual(order, [...order].sort((a, b) => a - b), `seed ${seed}`);
    }
  }
});

test('tiles fill rows that never grow wider than the row', () => {
  const tiles = [1, 1, 2, 3, 1, 2, 2, 1].map((units) => ({ units }));
  const rows = rowsOf(tiles, 4);
  assert.deepEqual(rows.flat(), tiles);
  assert.ok(rows.every((row) => row.length > 0 && row.reduce((sum, { units }) => sum + units, 0) <= 4));
});

test('the columns always fill the window between its edges', () => {
  for (const [wide, tall] of [[320, 480], [568, 230], [1240, 930], [2560, 950]] as const) {
    const { columns, between, columnWide, edge } = roomFor(wide, tall, 14);
    assert.ok(Math.abs(columns * columnWide + (columns - 1) * between + 2 * edge - wide) < 1e-6 && columnWide >= 250);
  }
});

test('each slide knows which page it belongs to and its number there', () => {
  const lengths = [2, 1, 4];
  const leaves = Array.from({ length: slidesIn(lengths) }, (_, index) => leafAt(index, lengths));
  assert.deepEqual(leaves.map(({ name, within, of }) => `${name}: ${within + 1} of ${of}`), ['0: 1 of 2', '0: 2 of 2', '1: 1 of 1', '2: 1 of 4', '2: 2 of 4', '2: 3 of 4', '2: 4 of 4']);
  leaves.forEach(({ name, within }, index) => assert.equal(indexOfLeaf(name, within, lengths), index));
  assert.equal(indexOfLeaf(0, 9, lengths), 1);
});

test('the look of the laboratory asks for no scrolling anywhere', () => {
  assert.doesNotMatch(LOOK, /overflow[a-z-]*:[^;]*(auto|scroll)/);
});

test('the row of atoms has slides of its own that hold every atom once and never more than fits', () => {
  const tiles = Array.from({ length: 80 }, (_, index) => ({ units: 1 + (index % 7 === 0 ? 2 : 0) }));
  for (const [wide, tall] of [[292, 420], [540, 230], [1180, 800], [2500, 950]] as const) {
    const shape = pickerShape(wide, tall);
    const slides = pickerSlides(tiles, shape);
    assert.deepEqual(slides.flat(2), tiles);
    assert.ok(slides.every((rows) => rows.length <= shape.rows && rows.every((row) => row.reduce((sum, { units }) => sum + units, 0) <= shape.across)));
    assert.ok(shape.across * ATOM_PICKER.tile <= wide);
  }
});
