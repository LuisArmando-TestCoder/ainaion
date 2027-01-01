/** @central Holds what a place promises: a thing without one is bent by nothing, parents add up and stay in range, and the words reach a layered texture by name and in order. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handedDown, PLACE_SAYS, PLACE_WGSL, PLACELESS, saidByPlace } from '../src/engine/mappings/places/index.ts';
import { layeredWgsl, SOIL_GRAMMAR } from '../src/engine/mappings/textures/index.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { landPlaceAt } from '../src/engine/world/land-place.ts';
import { dampAt } from '../src/engine/world/waterside.ts';
import { normalize, type Vec3 } from '../src/engine/math/vec3.ts';

test('a thing without a place is told nothing, and a parent that says nothing changes nothing', () => {
  assert.ok(PLACE_SAYS.every((word) => PLACELESS[word] === 0));
  const own = { ...PLACELESS, aged: 0.4, damp: -0.2 };
  assert.deepEqual(handedDown(PLACELESS, own), own);
  assert.deepEqual(handedDown(own, {}), own);
});

test('places add up and never leave their range', () => {
  const soaked = { ...PLACELESS, damp: 0.8 };
  assert.equal(handedDown(soaked, { damp: 0.8 }).damp, 1);
  assert.equal(handedDown({ ...soaked, damp: -0.8 }, { damp: -0.8 }).damp, -1);
});

test('the words of a place stand in one order on both sides, and a grammar hears them by name', () => {
  const places = PLACE_SAYS.map((word) => PLACE_WGSL.indexOf(`  ${word}: f32`));
  assert.ok(places.every((place, index) => place > (places[index - 1] ?? 0)));
  assert.equal(saidByPlace(['packed', 'damp']), 'packed, place.damp');
  assert.match(layeredWgsl('soilGrown', SOIL_GRAMMAR), /packed: f32, damp: f32/);
});

test('land tells every place in range, and water soaks what it touches', () => {
  const planet = buildPlanet(7);
  const ways: readonly Vec3[] = [[0.3, 0.2, 0.9], [-0.7, 0.1, 0.4], [0.1, 0.98, 0.1], [0.5, -0.6, 0.2]];
  const told = ways.map((way) => landPlaceAt(planet, normalize(way)));
  for (const place of told) for (const word of PLACE_SAYS) assert.ok(place[word] >= -1 && place[word] <= 1, word);
  assert.ok(told[2]!.cold > 0.5);
  assert.equal(dampAt({}, [0, 1, 0], 0, 7), 1);
  assert.equal(dampAt({}, [0, 1, 0], 9, 7), 0);
});
