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

test('a script that sets the hour never presses an entry that also takes him to a place', () => {
  const pressesHour = /\[data-hour="[^\]]*"\](?!:not\(\[data-place\]\))/;
  const straying = readdirSync('scripts').filter((name) => name.endsWith('.mjs') && pressesHour.test(readFileSync(`scripts/${name}`, 'utf8')));
  assert.deepEqual(straying, []);
});
