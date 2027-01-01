/** @central Holds that the written ways of working in docs/ name only files and functions that exist, so they cannot quietly grow old. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const pages = readdirSync('docs').filter((file) => file.endsWith('.md')).map((file) => ({ file, text: readFileSync(`docs/${file}`, 'utf8') }));
const named = (text: string): readonly string[] => [...text.matchAll(/`([^`\s]+)`/g)].map(([, name]) => name!);
const isPath = (name: string): boolean => name.includes('/') || name.endsWith('.md');

test('every file a page names is there', () => {
  assert.deepEqual(pages.flatMap(({ file, text }) => named(text).filter((name) => isPath(name) && !existsSync(name)).map((name) => `${file}: ${name}`)), []);
});

test('every function a page names is still written in a file it names', () => {
  for (const { file, text } of pages) {
    const sources = named(text).filter((name) => name.endsWith('.ts') && existsSync(name)).map((name) => readFileSync(name, 'utf8')).join('\n');
    assert.deepEqual(named(text).filter((name) => /^[a-z]+[A-Z]\w+$/.test(name) && !sources.includes(name)), [], file);
  }
});
