import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { NOT_SETTINGS, SETTINGS } from '../src/config/settings.ts';

const EXPORTED_TABLE = /^export const ([A-Z][A-Z_0-9]*)(?:: [^=]+)? = \{/gm;
const EXPORTED = /^export const ([A-Z][A-Z_0-9]*)\b/gm;

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sourceFiles(join(folder, entry.name)) : entry.name.endsWith('.ts') ? [join(folder, entry.name)] : []));
}

const sources = sourceFiles('src').map((file) => readFileSync(file, 'utf8'));
const namesIn = (pattern: RegExp): Set<string> => new Set(sources.flatMap((source) => [...source.matchAll(pattern)].map((match) => match[1]!)));
const exportedTables = namesIn(EXPORTED_TABLE);
const exported = namesIn(EXPORTED);
const STILL_SHARED = ['CALM', 'CROWN_ROOM', 'MATTER', 'SHAPE', 'STILL', 'TRAIL'];
const registered = new Set(Object.values(SETTINGS).flatMap((group) => Object.keys(group)));

test('every exported settings table is listed in the central registry', () => {
  const missing = [...exportedTables].filter((name) => !registered.has(name) && !NOT_SETTINGS.includes(name));
  assert.deepEqual(missing, [], 'add these to src/config/settings.ts, or to NOT_SETTINGS if they are states rather than settings');
});

test('the registry lists nothing that no longer exists', () => {
  assert.deepEqual([...registered].filter((name) => !exported.has(name)), []);
  assert.deepEqual(NOT_SETTINGS.filter((name) => !exported.has(name)), []);
});

test('no setting is listed under two groups', () => {
  const names = Object.values(SETTINGS).flatMap((group) => Object.keys(group));
  assert.equal(names.length, new Set(names).size);
});

test('no two tables share a name, or one of them hides from the registry', () => {
  const named = sources.flatMap((source) => [...source.matchAll(EXPORTED_TABLE)].map((match) => match[1]!));
  const shared = [...new Set(named.filter((name, index) => named.indexOf(name) !== index))].sort();
  assert.deepEqual(shared, STILL_SHARED, 'give the new table a name of its own, and strike a name from STILL_SHARED once it is free');
});
