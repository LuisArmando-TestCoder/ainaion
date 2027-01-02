/** @central Holds the rooms laid out by pictures to their word: the code says what the pictures say, what is locked never moves, what is free still fits whatever the dice, and a field of crops, a market stall and a person with a routine are filled by the very same rule. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Accepted, type ColourKey, type ColourMap, fieldsOf, filled, PERSON, type Picture } from '../src/engine/mappings/levels/index.ts';
import { doMeet } from '../src/engine/world/burrow/index.ts';
import { diceOf } from '../src/engine/world/dice.ts';
import { type Furnished, HOTELS, painted, PAINTED_ROOM, ROOM_KEY, roomIn, together } from '../src/engine/world/hotel/index.ts';
import { ROOM_PICTURES } from '../src/engine/world/hotel/room-pictures.ts';
import { ROOM_MAPS, roomMapsWritten } from '../scripts/read-room-maps.mjs';

const WHITE: Picture = { colours: ['#ffffff'], rows: ['aaaa', 'aaaa', 'aaaa'] };
const MOST_DICE = 60;
const LOCKED: readonly string[] = ['shelf', 'table', 'chandelier'];
const SUNK = 0.05;

const library = HOTELS[0]!.cellNamed('the library');
const laid = painted({ metres: PAINTED_ROOM.metres, what: ROOM_PICTURES['library-what'], holds: ROOM_PICTURES['library-holds'] }, ROOM_KEY);
const throws: readonly Furnished[] = Array.from({ length: MOST_DICE }, (_, nth) => together(laid(roomIn({ ...library, dice: nth / MOST_DICE / 2 }))));
const standsOf = ({ stands }: Furnished, isLocked: boolean): string => JSON.stringify(stands.filter(({ name }) => LOCKED.includes(name) === isLocked));

test('the code says what the pictures of the rooms say', async () => {
  assert.equal(readFileSync(ROOM_MAPS, 'utf8'), await roomMapsWritten(), 'run node scripts/read-room-maps.mjs');
});

test('what is locked stands the same whatever the dice, and what is free changes with them', () => {
  assert.equal(new Set(throws.map((room) => standsOf(room, true))).size, 1);
  assert.ok(new Set(throws.map((room) => standsOf(room, false))).size > MOST_DICE / 2);
});

test('however the dice fall, nothing stands in another thing or outside the room, and there are seats, pots and things on the table', () => {
  for (const { stands, accepts, laid: small } of throws) {
    stands.forEach((one, nth) => stands.slice(nth + 1).forEach((other) => assert.ok(!doMeet(one, other), `${one.name} in ${other.name}`)));
    for (const { name, low, high } of stands) assert.ok([0, 2].every((axis) => low[axis]! >= library.low[axis]! - SUNK && high[axis]! <= library.high[axis]! + SUNK), name);
    assert.ok(accepts.filter(({ takes }) => takes === PERSON).length >= 5 && small.length >= 3);
  }
});

const thing = (id: string, type: string, half: number, kilograms = 1): Accepted => ({ id, types: [type], footing: { out: [half, half] }, tall: 0.3, kilograms });
const field = (colour: string, key: ColourKey, metres = 1): ReturnType<typeof fieldsOf> => fieldsOf({ metres, what: { colours: [colour], rows: WHITE.rows }, holds: WHITE } satisfies ColourMap, key);

test('crops in a field, goods on a stall and a person with a routine are taken by the same rule', () => {
  const [soil] = field('#6b4423', { '#6b4423': { takes: 'crop', most: 12, apart: 0.1 } });
  const crops = filled(soil!.accepting, [thing('barley', 'crop', 0.2), thing('a goat', 'animal', 0.2)], { dice: diceOf(7, 1) });
  assert.equal(crops.length, 12);
  assert.ok(crops.every((crop) => crop.thing.id === 'barley'));
  const [stall] = field('#aa3311', { '#aa3311': { takes: 'goods', most: 3 } }, 0.3);
  assert.deepEqual(filled(stall!.accepting, ['bread', 'cheese', 'cloth'].map((id) => thing(id, 'goods', 0.1)), { dice: diceOf(7, 2), kinds: 'each another' }).map((one) => one.thing.id).sort(), ['bread', 'cheese', 'cloth']);
  const [oven] = field('#ffcc00', { '#ffcc00': { takes: PERSON, only: 'the baker', most: 1 } });
  const people = [thing('the smith', PERSON, 0.25, 80), thing('the baker', PERSON, 0.25, 70)];
  assert.deepEqual(filled(oven!.accepting, people, { dice: diceOf(7, 3) }).map((one) => one.thing.id), ['the baker']);
});

test('a colour a little off is understood, and one that nobody knows is refused', () => {
  const key: ColourKey = { '#3f7fbf': { takes: 'seat' } };
  assert.equal(field('#447cc4', key)[0]!.accepting.takes, 'seat');
  assert.throws(() => field('#ff00ff', key), /No colour/);
});
