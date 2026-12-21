import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Footprint } from '../src/engine/physics/footprints.ts';
import { createSandFeed, furrowBehind, packSand, pressedInto, type Wader } from '../src/engine/physics/sand-feed.ts';
import type { Biome } from '../src/engine/world/biome.ts';
import { DEEPEST_PRINT, GROUND_KINDS, groundKindAt, groundKindOf, MATTER, printResponse } from '../src/engine/world/ground-kind.ts';
import { meadowHomeNear, pastureOf } from '../src/engine/world/home.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { SAND, SAND_FLOATS } from '../src/engine/world/sand-params.ts';
import { startDirection } from '../src/engine/physics/simulation.ts';
import { sunDirection } from '../src/engine/world/sky.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const NOTHING: Biome = { rock: 0, snow: 0, meadow: 0, sand: 0, dry: 0, scree: 0, straw: 0 };

test('the ground underfoot is named after the biome that covers most of it', () => {
  assert.equal(groundKindOf({ ...NOTHING, sand: 0.7, meadow: 0.3 }), 'sand');
  assert.equal(groundKindOf({ ...NOTHING, meadow: 0.6, sand: 0.4 }), 'grass');
  assert.equal(groundKindOf({ ...NOTHING, snow: 0.9, rock: 0.1 }), 'snow');
  assert.equal(groundKindOf({ ...NOTHING, rock: 0.8, meadow: 0.2 }), 'rock');
  assert.equal(groundKindOf({ ...NOTHING, rock: 0.8, meadow: 0.2, scree: 0.9 }), 'gravel');
});

test('softer ground takes a deeper print: snow deepest, then sand, turf, gravel, and rock none', () => {
  const depth = (kind: (typeof GROUND_KINDS)[number]): number => printResponse(kind).depth;
  assert.equal(depth('sand'), 1);
  assert.equal(depth('snow'), DEEPEST_PRINT);
  assert.ok(depth('snow') > depth('sand') && depth('sand') > depth('grass') && depth('grass') > depth('gravel') && depth('gravel') > 0);
  assert.equal(depth('rock'), 0);
});

test('ground that cannot be squeezed piles up a rim: sand most, snow hardly any', () => {
  assert.equal(printResponse('sand').rim, 1);
  assert.ok(printResponse('snow').rim <= 0.1);
  assert.ok(printResponse('grass').rim > printResponse('snow').rim && printResponse('grass').rim < 1);
  GROUND_KINDS.forEach((kind) => assert.ok(MATTER[kind].poisson >= 0 && MATTER[kind].poisson <= 0.5));
});

test('sand slumps back, snow keeps its walls and turf does not flow at all', () => {
  assert.equal(printResponse('sand').creep, 1);
  assert.ok(printResponse('snow').creep < 0.25);
  assert.equal(printResponse('grass').creep, 0);
});

const print: Footprint = { position: [0, 430, 0], forward: [1, 0, 0], side: 1, strength: 0.5 };
const wader = (z: number): Wader => ({ position: [0, 430, z], slide: 0, swim: 0, wading: 0, feet: [{ side: 'L', position: [0, 430, z], lift: 0 }] });

test('a print pressed into snow reaches the bed deeper and rimless, and nothing is pressed into rock', () => {
  const inSand = pressedInto(print, printResponse('sand'));
  const inSnow = pressedInto(print, printResponse('snow'));
  assert.equal(inSand.strength, print.strength);
  assert.equal(inSnow.strength, print.strength * DEEPEST_PRINT);
  assert.ok(inSnow.rim < inSand.rim);
  assert.equal(furrowBehind([0, 430, 0], wader(0.1).feet[0]!, wader(0.1), printResponse('rock')), null);
  assert.ok(furrowBehind([0, 430, 0], wader(0.1).feet[0]!, wader(0.1), printResponse('snow'))!.plough.depth > furrowBehind([0, 430, 0], wader(0.1).feet[0]!, wader(0.1))!.plough.depth);
});

test('the bed is told how fast the ground under the walker flows', () => {
  const feed = createSandFeed();
  const onSnow = packSand(feed.next(wader(0), [print], 1, 0, () => 'snow'), new Float32Array(SAND_FLOATS));
  assert.equal(onSnow[8], Math.fround(printResponse('snow').creep));
  assert.equal(onSnow[SAND.headerFloats + 3], Math.fround(print.strength * DEEPEST_PRINT));
  assert.equal(onSnow[SAND.headerFloats + 11], Math.fround(printResponse('snow').rim));
  assert.equal(packSand(createSandFeed().next(wader(0), [print], 1, 0), new Float32Array(SAND_FLOATS))[8], 1);
});

test('the real world starts the being on grass', () => {
  const planet = buildPlanet(WORLD_SEED);
  assert.equal(groundKindAt(planet, meadowHomeNear(startDirection(sunDirection(0)), pastureOf(planet))), 'grass');
});
