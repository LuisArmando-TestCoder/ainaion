/** @central Holds that dreams.md, guardrails.md and enhancements.md stay true: every file, script, lint rule and test that they name as a guard still exists. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const GUARDRAILS = readFileSync('guardrails.md', 'utf8');
const dreams = ['dreams.md', 'enhancements.md'].map((file) => readFileSync(file, 'utf8')).concat(GUARDRAILS).join('\n');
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
  assert.deepEqual(named(/`(ainaion\/[\w-]+)`/g).filter((rule) => ![`'${rule}': 'error'`, `'${rule}': ['error'`].some((set) => lintRules.includes(set))), []);
});

test('every test that the guardrails name is written', () => {
  const quoted = [...GUARDRAILS.matchAll(/`([^`]+)`(?: and `([^`]+)`)? in `(tests\/[^`]+)`/g)].flatMap(([, first, second, file]) => [first, second].flatMap((title) => (title ? [{ title, file: file! }] : [])));
  assert.ok(quoted.length > 8);
  assert.deepEqual(quoted.filter(({ title, file }) => !readFileSync(file, 'utf8').includes(title)), []);
});
