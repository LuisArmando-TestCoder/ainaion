/** @central Another game, small and whole, made on the engine without touching it: two planets and a sun of its own, a flight between them, two songs and what its music is told. Nothing here comes from src/game or src/app, and no name of this game is spoken. Whatever crosses from the engine into src/game is shown here in other hands, so the engine is known to need only what it is given. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { massPulling } from '../src/engine/gravity/index.ts';
import { distanceBetween, length, normalize, type Vec3 } from '../src/engine/math/index.ts';
import { createConductor, type LandSong, type Listening, NOTHING_TOLD, RESTED_MOOD, sway } from '../src/engine/music/index.ts';
import { aimedContact, bodyContacts, createStarMap, heavyBody, routeBetween, spaceGate, spacePlace, wayToPlanet } from '../src/engine/world/index.ts';

type Isle = 'ash' | 'reed';
const AWAY = 5e6;
const SUN_AT: Vec3 = [AWAY / 2, 0, 0];
const ISLES = { ash: massPulling([0, 0, 0], 300, 4), reed: massPulling([AWAY, 0, 0], 900, 12) } as const;

const map = createStarMap<Isle, 'ember sun' | 'kite'>({
  planets: ['ash', 'reed'],
  still: [heavyBody('ash', ISLES.ash), { name: 'ember sun', at: SUN_AT, radius: 40000 }, heavyBody('reed', ISLES.reed)],
  moving: (seconds) => [{ name: 'kite', at: [0, 2000 + seconds, 0], radius: 5 }],
});

test('its planets pull as its chart says, and what moves is where the chart puts it', () => {
  for (const [isle, radius, pull] of [['ash', 300, 4], ['reed', 900, 12]] as const) assert.ok(Math.abs(length(map.pullAt(spacePlace(isle, [0, radius, 0]), 0)) - pull) < 0.01, isle);
  assert.deepEqual(map.bodiesAt(7).map(({ name }) => name), ['ash', 'ember sun', 'reed', 'kite']);
  assert.deepEqual(map.bodiesAt(7).at(-1)!.at, [0, 2007, 0]);
});

test('a place goes from one frame to the other and back', () => {
  const start = spacePlace('ash', [1.25, 300, -7]);
  assert.ok(distanceBetween(map.seenIn(map.seenIn(start, 'reed'), 'ash').at, start.at) < 1e-6);
});

test('a flight from one to the other leaves room for its sun and arrives at a gate of its own', () => {
  const from = spacePlace('ash', [2000, 0, 0]);
  const gate = spaceGate(map, 'reed', 5000, from);
  assert.ok(Math.abs(length(gate.at) - 5000) < 1e-6);
  assert.ok(wayToPlanet(map, from, 'reed')[0] > 0.999);
  const route = routeBetween(from.at, map.seenIn(gate, 'ash').at, map.bodiesAt(0).filter(({ name }) => name === 'ember sun'));
  assert.ok(distanceBetween(route.placeAt(route.metres / 2), SUN_AT) > 40000);
  assert.equal(aimedContact(bodyContacts(map.bodiesAt(0), from.at), normalize([1, 0, 0]))?.kind, 'ember sun');
});

test('a chart that names a planet and not its weight is refused', () => {
  assert.throws(() => createStarMap<Isle, never>({ planets: ['ash', 'reed'], still: [heavyBody('ash', ISLES.ash)], moving: () => [] }), /reed/);
});

const TIDE: LandSong = {
  feels: 'peace', sings: null, seed: 5, scale: ['A', 'B', 'C#', 'E', 'F#'], harmonies: [['A', 'E', 'C#'], ['F#', 'C#', 'A']], paces: [4, 5], players: 1, timbre: 'harp', from: 36, notes: [2, 4], speaks: 48,
  sections: [0, 1, 2, 3].map(() => ({ finest: 8, ornaments: 0, turn: 'plain', answers: 0.5, vibrato: 'none' })) as unknown as LandSong['sections'],
  choir: 0.4, levels: { high: 0.8, middle: 0.7, brass: 0.6 }, echo: 0.3, arrivesInBars: 4,
};
const SONGS = { tide: TIDE, harvest: { ...TIDE, feels: 'joy', seed: 9, paces: [5, 4] } } as const satisfies Record<string, LandSong>;

test('its own two songs are played, and one is carried into the next', () => {
  const conductor = createConductor(SONGS);
  const heard = new Set<keyof typeof SONGS>();
  for (let now = 0; now < 90; now += 1 / 30) conductor.step(now, now < 20 ? 'tide' : 'harvest', RESTED_MOOD).notes.forEach(({ song }) => heard.add(song));
  assert.deepEqual([...heard], ['tide', 'harvest']);
  assert.deepEqual(conductor.step(90, 'harvest', RESTED_MOOD).parts.map(({ song }) => song), ['harvest']);
});

test('its music is told of its own songs and of no piece', () => {
  const before: Listening<keyof typeof SONGS, never> = { ...NOTHING_TOLD, song: 'tide' };
  const after = sway(before, { ...before, song: 'harvest', wind: 1 }, 0.1);
  assert.equal(after.song, 'harvest');
  assert.ok(after.wind > 0 && after.wind < 1);
});

test('this file takes nothing from the game or its page', () => {
  assert.doesNotMatch(readFileSync('tests/another-game.test.ts', 'utf8'), /from '[^']*src\/(?:game|app|config)\//);
});
