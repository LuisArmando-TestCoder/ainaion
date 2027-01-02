import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { colourOfLine } from '../server/line-colour.ts';
import { relayKnowsBelongings, relayKnowsThings } from '../src/engine/net/notes.ts';
import { colourFrom, isColour, NO_COLOUR, PERSON_COLOURS, readRelayNote, relayNote } from '../src/engine/net/index.ts';

const ADDRESS = '203.0.113.77';
const lineFrom = (remoteAddress: string, headers = {}) => colourOfLine({ headers, socket: { remoteAddress } });

test('one address always gives one colour, behind a door or not, and addresses are spread over the colours', () => {
  assert.equal(lineFrom(ADDRESS), lineFrom(ADDRESS));
  assert.equal(lineFrom(ADDRESS), lineFrom('10.0.0.1', { 'x-forwarded-for': `${ADDRESS}, 10.0.0.9` }));
  const colours = Array.from({ length: 200 }, (_, last) => lineFrom(`203.0.113.${last}`));
  assert.ok(colours.every((colour) => isColour(colour) && colour !== NO_COLOUR));
  assert.ok(new Set(colours).size > 80);
});

test('an address is never kept, written down or sent: only its colour leaves the file that reads it', () => {
  const [rooms, line] = ['rooms.mjs', 'line-colour.ts'].map((file) => readFileSync(new URL(`../server/${file}`, import.meta.url), 'utf8'));
  assert.doesNotMatch(rooms!, /remoteAddress|x-forwarded-for/);
  assert.doesNotMatch(line!, /console|writeFile|Map\(|Set\(/);
  assert.match(line!, /createHmac\('sha256', secret\)/);
});

test('the colours go once round and leave nobody without one', () => {
  assert.equal(colourFrom(Uint8Array.of(0, 0)), 1);
  assert.equal(colourFrom(Uint8Array.of(0, PERSON_COLOURS - 1)), PERSON_COLOURS);
  assert.equal(colourFrom(Uint8Array.of(0, PERSON_COLOURS)), 1);
});

test('everybody learns their own colour, and a relay that knows none tells none', () => {
  const told = (colour: number): number => readRelayNote(relayNote({ here: [0, 3], seat: 3, shift: [0, 0, 0], colour })).colour;
  assert.deepEqual([NO_COLOUR, 1, PERSON_COLOURS, PERSON_COLOURS + 1].map(told), [NO_COLOUR, 1, PERSON_COLOURS, NO_COLOUR]);
  const note = relayNote({ here: [], seat: 0, shift: [0, 0, 0], colour: PERSON_COLOURS });
  assert.ok(relayKnowsBelongings(note) && relayKnowsThings(note));
});
