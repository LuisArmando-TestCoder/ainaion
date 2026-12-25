/** @central A test run never starts on a Mac that another run holds or that is already busy, and always starts elsewhere. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refusal, SHARED_MACHINE } from '../scripts/one-at-a-time.mjs';

const QUIET = { platform: 'darwin', load: 1, cores: 12, holder: undefined };

test('a quiet Mac that nobody holds lets a run start', () => {
  assert.equal(refusal(QUIET), undefined);
});

test('a Mac that another run holds refuses, and names the run', () => {
  assert.match(refusal({ ...QUIET, holder: 4242 }) ?? '', /4242/);
});

test('a busy Mac refuses from the share of its cores upward', () => {
  const busy = QUIET.cores * SHARED_MACHINE.busyShareOfCores;
  assert.equal(refusal({ ...QUIET, load: busy }), undefined);
  assert.match(refusal({ ...QUIET, load: busy + 0.1 }) ?? '', /busy/);
});

test('a machine that draws in software never refuses', () => {
  assert.equal(refusal({ platform: 'linux', load: 99, cores: 4, holder: 4242 }), undefined);
});
