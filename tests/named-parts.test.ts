/** @central Holds the stopwatch to its word: whatever the renderer records before the picture itself begins is named first, so no part is ever blamed for the work of the one after it. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const NAMES_A_PART = /\bruns\('|stopwatch\.part\('/;
const RECORDS = /\(encoder\b|=> pass\.\w+\(encoder/;

test('every work recorded before the picture is counted under a name of its own', () => {
  const written = readFileSync(new URL('../src/engine/gpu/renderer.ts', import.meta.url), 'utf8');
  const before = written.slice(written.indexOf('return pipeline.draw(')).split('\n').slice(1);
  const unnamed = before.filter((line, nth) => RECORDS.test(line) && !NAMES_A_PART.test(line) && !NAMES_A_PART.test(before[nth - 1] ?? ''));
  assert.ok(before.some((line) => RECORDS.test(line)));
  assert.deepEqual(unnamed, []);
});
