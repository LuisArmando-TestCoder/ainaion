import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { wholeView } from '../lint/whole-view.js';

const linter = new Linter();
const config = [{ plugins: { ainaion: { rules: { 'whole-view': wholeView } } }, rules: { 'ainaion/whole-view': 'error' } }] as unknown as Linter.Config[];
const problemsIn = (code: string): number => linter.verify(code, config).length;

test('nothing is shown or hidden by where the middle of the picture points', () => {
  assert.equal(problemsIn('const near = dot(sub(at, eye), gaze) > away * 0.6;'), 1);
  assert.equal(problemsIn('const near = dot(normalize(sub(at, eye)), looking) > 0.5;'), 1);
  assert.equal(problemsIn('const turn = Math.atan2(dot(looking, right), dot(looking, ahead));'), 0);
});

test('nothing counts as seen by a single line of sight', () => {
  assert.equal(problemsIn('const step = { isSeen: (at) => sight.clear(eye, at) };'), 1);
  assert.equal(problemsIn('function portalSeen(portal) { return probes.some((probe) => sight.clear(eye, probe)); }'), 1);
  assert.equal(problemsIn('const isMuffled = !sight.clear(ear, source);'), 0);
  assert.equal(problemsIn('const isSeen = (at) => seenBy(lens)(at, 2);'), 0);
});

test('how far a drawn mesh reaches is measured and never typed', () => {
  assert.equal(problemsIn('export const BOATS_SEEN = { within: 260, reach: 2.9 };'), 1);
  assert.equal(problemsIn('export const TEMPLES_SEEN = { within: 620, courts: { reach: 62 } };'), 1);
  assert.equal(problemsIn('export const BOATS_SEEN = { within: 260, sways: 1.1 };'), 0);
});
