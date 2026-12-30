/** @central Holds that obstacles give the way around themselves, whatever ground they stand on, and that a way is only offered where one can walk. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beside, type Cell, createKnownGround } from '../src/engine/life/index.ts';

const drawn = (rows: readonly string[]) => {
  const isOpen = ({ i, j }: Cell): boolean => rows[j]?.[i] !== undefined && rows[j]![i] !== '#';
  return { isOpen, ground: createKnownGround({ mayStep: (from, way) => isOpen(from) && isOpen(beside(from, way)) }) };
};

test('a wall gives a way round its end, and every corner of the way can be stood on', () => {
  const { ground, isOpen } = drawn(['.........', '....#....', '....#....', '....#....', '.........', '.........']);
  const { cells, reaches } = ground.wayOver({ i: 1, j: 2 }, { i: 7, j: 2 });
  assert.ok(reaches);
  assert.ok(cells.length > 2);
  assert.ok(cells.every(isOpen));
});

test('open ground is crossed in one stretch', () => {
  const { cells, reaches } = drawn(['......', '......', '......']).ground.wayOver({ i: 0, j: 0 }, { i: 5, j: 2 });
  assert.ok(reaches);
  assert.equal(cells.length, 2);
});

test('what is walled in is not reached', () => {
  const { ground } = drawn(['.......', '..###..', '..#.#..', '..###..', '.......']);
  assert.equal(ground.wayOver({ i: 0, j: 0 }, { i: 3, j: 2 }).reaches, false);
});
