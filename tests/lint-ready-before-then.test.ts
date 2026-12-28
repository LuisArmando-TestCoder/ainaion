import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { readyBeforeThen } from '../lint/ready-before-then.js';

const linter = new Linter();
const config = [{ plugins: { ainaion: { rules: { 'ready-before-then': readyBeforeThen } } }, rules: { 'ainaion/ready-before-then': 'error' } }] as unknown as Linter.Config[];
const problemsIn = (code: string): number => linter.verify(code, config).length;

test('what the ending of a work touches is made before the work begins', () => {
  assert.equal(problemsIn('const caves = load().then(() => { volume.forget(); }); const volume = make();'), 1);
  assert.equal(problemsIn('async function begin() { const caves = load().then((laid) => { open(laid); volume.forget(); }); await more(); const volume = make(); }'), 1);
  assert.equal(problemsIn('const volume = make(); const caves = load().then(() => { volume.forget(); });'), 0);
});

test('its own names and functions that are lifted are free to stand anywhere', () => {
  assert.equal(problemsIn('load().then((laid) => { const floor = laid.floor; open(floor); }); function open() {}'), 0);
  assert.equal(problemsIn('const study = () => { load().then(() => { refresh(); }); }; const refresh = () => {};'), 0);
  assert.equal(problemsIn('each((one) => later(one)); const later = () => 1;'), 0);
});
