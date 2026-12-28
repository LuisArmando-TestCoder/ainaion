/** @central Holds that dreams.md stays true: every file, script and lint rule it names as the guard of a past mistake still exists. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dreams = readFileSync('dreams.md', 'utf8');
const scripts: Readonly<Record<string, string>> = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
const lintRules = readFileSync('eslint.config.js', 'utf8');

const named = (pattern: RegExp): readonly string[] => [...dreams.matchAll(pattern)].map(([, name]) => name!);

test('every file that the dreams name is there', () => {
  const files = named(/`((?:src|tests|scripts|verify|lint)\/[^`\s]+|\.gitattributes)`/g);
  assert.ok(files.length > 0);
  assert.deepEqual(files.filter((file) => !existsSync(file)), []);
});

test('every command and lint rule that the dreams name is there', () => {
  assert.deepEqual(named(/`npm run ([\w:-]+)`/g).filter((name) => !(name in scripts)), []);
  assert.deepEqual(named(/`(ainaion\/[\w-]+)`/g).filter((rule) => !lintRules.includes(`'${rule}': 'error'`)), []);
});
