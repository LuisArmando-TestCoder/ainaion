import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { NOT_SETTINGS, SETTINGS } from '../src/config/settings.ts';

const EXPORTED_TABLE = /^export const ([A-Z][A-Z_0-9]*)(?:: [^=]+)? = \{/gm;

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sourceFiles(join(folder, entry.name)) : entry.name.endsWith('.ts') ? [join(folder, entry.name)] : []));
}

const exportedTables = new Set(sourceFiles('src').flatMap((file) => [...readFileSync(file, 'utf8').matchAll(EXPORTED_TABLE)].map((match) => match[1]!)));
const registered = new Set(Object.values(SETTINGS).flatMap((group) => Object.keys(group)));

test('every exported settings table is listed in the central registry', () => {
  const missing = [...exportedTables].filter((name) => !registered.has(name) && !NOT_SETTINGS.includes(name));
  assert.deepEqual(missing, [], 'add these to src/config/settings.ts, or to NOT_SETTINGS if they are states rather than settings');
});

test('the registry lists nothing that no longer exists', () => {
  assert.deepEqual([...registered].filter((name) => !exportedTables.has(name)), []);
  assert.deepEqual(NOT_SETTINGS.filter((name) => !exportedTables.has(name)), []);
});

test('no setting is listed under two groups', () => {
  const names = Object.values(SETTINGS).flatMap((group) => Object.keys(group));
  assert.equal(names.length, new Set(names).size);
});
