import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('a script that serves the page lets go of every connection, so that it ends when its work does', () => {
  const holding = readdirSync('scripts')
    .filter((name) => name.endsWith('.mjs'))
    .map((name) => ({ name, lines: readFileSync(`scripts/${name}`, 'utf8').split('\n').map((line) => line.trim()) }))
    .filter(({ lines }) => lines.some((line, index) => line.includes('server.close()') && lines[index - 1] !== 'server.closeAllConnections();'));
  assert.deepEqual(holding.map(({ name }) => name), []);
});
