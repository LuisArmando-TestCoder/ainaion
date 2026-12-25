import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHEAT_HOURS, CHEAT_PLACES, CHEAT_SUN, hourOf, isCheatHour, isCheatPlace, secondsUntil } from '../src/app/cheats.ts';
import { SWIM } from '../src/engine/anim/swim.ts';
import { dot, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { groundKindAt } from '../src/engine/world/ground-kind.ts';
import { isPlace, nearestPlace, nearestWhere, PLACES, SEARCH, waterDepthAt } from '../src/engine/world/places.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { DAY_SECONDS, FIRST_HOME, localClock, SKY_FRAME, sunDirection } from '../src/engine/world/sky.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const planet = buildPlanet(WORLD_SEED);
const start = FIRST_HOME;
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
  for (const name of CHEAT_HOURS) {
    const hour = hourOf(name, simulation.walker().position);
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

test('where the sun never rises or never sets, dawn is six and dusk is eighteen', () => {
  for (const pole of [SKY_FRAME.axis, SKY_FRAME.axis.map((value) => -value) as unknown as Vec3]) {
    assert.deepEqual([hourOf('dawn', pole), hourOf('dusk', pole)], [6, 18]);
  }
});

test('dawn and dusk land where the sun really rises and sets over the being, dawn before the lamps fold and dusk before they return', () => {
  const longitudeAndLatitude: readonly Vec3[] = [[1, 0, 0], [0.8, 0.5, 0.3], [-0.5, -0.6, 0.6]];
  for (const raw of longitudeAndLatitude) {
    const size = Math.hypot(...raw);
    const up: Vec3 = [raw[0] / size, raw[1] / size, raw[2] / size];
    const elevationAt = (seconds: number): number => sunDirection(seconds).reduce((sum, value, axis) => sum + value * up[axis]!, 0);
    for (const name of ['dawn', 'dusk'] as const) {
      const seconds = secondsUntil(hourOf(name, up), localClock(up, 0));
      assert.ok(Math.abs(elevationAt(seconds) - CHEAT_SUN[name]) < 1e-6);
      assert.equal(elevationAt(seconds + 1) > elevationAt(seconds), name === 'dawn');
    }
  }
});

test('the panel only acts on places and hours it knows', () => {
  assert.ok(CHEAT_PLACES.every(isCheatPlace));
  assert.ok(isCheatPlace('tree') && !isCheatPlace('moon') && !isCheatPlace(undefined));
  assert.ok(isCheatHour('dusk') && !isCheatHour('teatime') && !isCheatHour(undefined));
});
