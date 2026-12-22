import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHEAT_HOURS, CHEAT_PLACES, isCheatHour, isCheatPlace, secondsUntil } from '../src/app/cheats.ts';
import { SWIM } from '../src/engine/anim/swim.ts';
import { dot, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, planetGround, startDirection } from '../src/engine/physics/simulation.ts';
import { groundKindAt } from '../src/engine/world/ground-kind.ts';
import { isPlace, nearestPlace, nearestWhere, PLACES, SEARCH, waterDepthAt } from '../src/engine/world/places.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { DAY_SECONDS, localClock, sunDirection } from '../src/engine/world/sky.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const planet = buildPlanet(WORLD_SEED);
const start = startDirection(sunDirection(0));
const metresApart = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;

test('every kind of ground and deep water can be reached from the start', () => {
  for (const place of PLACES) {
    const there = nearestPlace(planet, place, start, SWIM.depth);
    assert.ok(there, `no ${place} within reach`);
    assert.ok(isPlace(planet, place, there, SWIM.depth));
    if (place === 'water') assert.ok(waterDepthAt(planet, there) > SWIM.depth);
    else assert.equal(groundKindAt(planet, there), place);
  }
});

test('the search returns the nearest ring that fits and gives up beyond its reach', () => {
  const beyond = (metres: number) => (direction: Vec3) => metresApart(direction, start) >= metres;
  const found = nearestWhere(start, beyond(100))!;
  assert.ok(metresApart(found, start) >= 100 && metresApart(found, start) < 100 + SEARCH.ringMetres + 1e-6);
  assert.ok(metresApart(nearestWhere(start, () => true)!, start) < 1e-3);
  assert.equal(nearestWhere(start, () => false), null);
});

test('teleporting puts the being on the ground at the new place, standing', () => {
  const simulation = createSimulation(planetGround(planet), start);
  const there = nearestPlace(planet, 'snow', start, SWIM.depth)!;
  simulation.teleport(there);
  const walker = simulation.walker();
  assert.ok(metresApart(walker.position.map((value) => value / Math.hypot(...walker.position)) as unknown as Vec3, there) < 0.01);
  assert.ok(Math.abs(Math.hypot(...walker.position) - planetGround(planet).under(there).radius) < 0.01);
  simulation.step({ forward: 0, turn: 0 }, 1 / 60);
  assert.ok(simulation.body().head.every(Number.isFinite));
});

test('setting the time skips forward to that local hour, never backward', () => {
  const simulation = createSimulation(planetGround(planet), start);
  for (const hour of Object.values(CHEAT_HOURS)) {
    const before = simulation.seconds();
    const wait = secondsUntil(hour, localClock(simulation.walker().position, before));
    assert.ok(wait >= 0 && wait < DAY_SECONDS);
    simulation.skip(wait);
    const now = localClock(simulation.walker().position, simulation.seconds()).hour;
    assert.ok(Math.min(Math.abs(now - hour), 24 - Math.abs(now - hour)) < 1e-6, `asked for ${hour}, got ${now}`);
  }
  const frozen = simulation.seconds();
  simulation.skip(-50);
  assert.equal(simulation.seconds(), frozen);
});

test('the panel only acts on places and hours it knows', () => {
  assert.ok(CHEAT_PLACES.every(isCheatPlace));
  assert.ok(isCheatPlace('tree') && !isCheatPlace('moon') && !isCheatPlace(undefined));
  assert.ok(isCheatHour('dusk') && !isCheatHour('teatime') && !isCheatHour(undefined));
});
