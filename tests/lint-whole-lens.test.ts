import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { wholeLens } from '../lint/whole-lens.js';

const linter = new Linter();
const config = [{ plugins: { ainaion: { rules: { 'whole-lens': wholeLens } } }, rules: { 'ainaion/whole-lens': 'error' } }] as unknown as Linter.Config[];
const problemsIn = (code: string): number => linter.verify(code, config).length;

test('a pass that takes the sides of a matrix itself is refused, since it would forget the mirror', () => {
  assert.equal(problemsIn("import { sidePlanes, sphereTouches } from '../math/frustum.ts';"), 1);
  assert.equal(problemsIn("import { aheadPlane } from '../math/frustum.ts';"), 1);
  assert.equal(problemsIn('const sees = seenBy({ viewProjection, camera });'), 1);
  assert.equal(problemsIn('const sees = inPicture(view.viewProjection);'), 1);
});

test('asking with the view itself is free', () => {
  assert.equal(problemsIn('const sees = seenBy(view, region); const planes = planesSeen(view);'), 0);
  assert.equal(problemsIn("import { sphereTouches } from '../math/frustum.ts';"), 0);
});
