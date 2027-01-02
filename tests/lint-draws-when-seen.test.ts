/** @central Holds that a new thing is only drawn where somebody sees it, and that the list of the older files that do not ask themselves only shrinks. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { ASKED_BEFORE, ASKED_ELSEWHERE, drawsWhenSeen, isBlind } from '../lint/draws-when-seen.js';

const MOST_ASKED_ELSEWHERE = 32;
const MOST_ASKED_BEFORE = 4;
const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'draws-when-seen': drawsWhenSeen } } }, rules: { 'ainaion/draws-when-seen': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string): number => new Linter().verify(code, config, { filename: 'src/engine/gpu/mangrove-pass.ts' }).length;

test('the files that draw without asking only become fewer, and each one listed still does', () => {
  assert.equal(ASKED_ELSEWHERE.length, MOST_ASKED_ELSEWHERE);
  assert.equal(ASKED_BEFORE.length, MOST_ASKED_BEFORE);
  assert.deepEqual(ASKED_ELSEWHERE.filter((piece) => !isBlind(readFileSync(`src/engine/gpu/${piece}.ts`, 'utf8'))), []);
});

test('a new pass that draws blindly is refused, and one that looks first is not', () => {
  assert.equal(complaints('pass.draw(6, 100);'), 1);
  assert.equal(complaints('for (const room of seenInHotel(eye, planes, isOpen).rooms) pass.draw(6, 100);'), 0);
  assert.equal(complaints('if (inPicture(view)(middle, reach)) pass.draw(6, 100);'), 0);
  assert.equal(complaints('if (isOverHorizon(middle)) pass.draw(6, 100);'), 1);
});

test('a new layer that sends many pieces is told which picture it is for, and one thing alone need not be', () => {
  const beside = (layer: string): number => complaints(`const body = { draw: (pass, view) => seenRuns(view, balls), ${layer} };`);
  assert.equal(beside('drawDown: (pass) => pass.drawIndexed(900, shells)'), 1);
  assert.equal(beside('drawDown: (pass) => levels.forEach(({ count }) => pass.draw(6, count))'), 1);
  assert.equal(beside('drawDown: (pass) => pass.drawIndirect(orders, 0)'), 1);
  assert.equal(beside('drawDown: (pass, view) => seenRuns(view, tufts).forEach(({ first, count }) => pass.draw(6, count, 0, first))'), 0);
  assert.equal(beside('drawVeil: (pass) => pass.draw(3)'), 0);
});
