import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entriesWithoutPicture } from '../lint/pictured-entries.js';

const groups = new Map([['place', new Set(['snow'])], ['hour', new Set(['dusk'])], ['key', new Set(['look'])]]);

test('an entry without a picture is named', () => {
  assert.deepEqual(entriesWithoutPicture('<div data-key="look"><kbd>L</kbd></div><div data-key="lens" data-added><kbd>U</kbd></div>', groups), ['data-key="lens"']);
});

test('a place at some hour is answered by its place, and what no table answers to is left alone', () => {
  assert.deepEqual(entriesWithoutPicture('<button data-place="snow" data-hour="midnight" aria-label="Nive"></button><button data-way="snow" hidden></button>', groups), []);
});
