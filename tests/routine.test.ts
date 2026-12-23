import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockLines } from '../src/app/readout.ts';
import { createCreature, headOf, stepCreature, type Creature } from '../src/engine/life/creature.ts';
import type { Stranger } from '../src/engine/life/mind.ts';
import type { Terrain } from '../src/engine/life/pathfinding.ts';
import { DAILY, dueTask, NOTHING_PLANNED, ticked, today, type Clock } from '../src/engine/life/routine.ts';
import { DUNE_SKINK } from '../src/engine/life/species.ts';
import { scale, dot, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { DAY_SECONDS, localClock, sunDirection, SKY_FRAME } from '../src/engine/world/sky.ts';
import { EAST, FLAT, pointAt, shapedTerrain, SPHERE_RADIUS } from './support/terrains.ts';

const STEP = 1 / 60;
const HOUR_SECONDS = DAY_SECONDS / 24;
const PLACES: readonly Vec3[] = [[1, 0.1, 0], [0, 0.3, 1], [-1, -0.2, 0.4], [0.3, 0.1, -1]];
const FAR_AWAY: Stranger = { position: pointAt(200, 200), forward: EAST, speed: 0 };
const SHORE_EAST = 8;
const POND: Terrain = shapedTerrain(({ east }) => (east > SHORE_EAST ? -0.05 : 0.3), SPHERE_RADIUS);
const hourAfter = (hour: number, from: number): number => (hour - from + 24) % 24;

test('local noon is when the sun stands highest over a place, wherever it is on the planet', () => {
  PLACES.forEach((place) => {
    const seconds = Array.from({ length: DAY_SECONDS }, (_, second) => second);
    const highest = seconds.reduce((best, second) => (dot(sunDirection(second), normalize(place)) > dot(sunDirection(best), normalize(place)) ? second : best), 0);
    assert.ok(Math.abs(localClock(place, highest).hour - 12) < 0.05, `noon read ${localClock(place, highest).hour}`);
  });
});

test('time zones follow the planet: a quarter turn east is six hours ahead, and time runs forward', () => {
  const here = SKY_FRAME.home;
  const quarterTurnEast = scale(SKY_FRAME.west, -1);
  assert.ok(Math.abs(hourAfter(localClock(quarterTurnEast, 100).hour, localClock(here, 100).hour) - 6) < 1e-9);
  assert.ok(Math.abs(hourAfter(localClock(here, 100 + HOUR_SECONDS).hour, localClock(here, 100).hour) - 1) < 1e-9);
});

test('the day number is global but turns over at each place\u2019s own midnight', () => {
  const [first, second] = [PLACES[0]!, PLACES[2]!];
  const midnightAt = (place: Vec3): number => Array.from({ length: DAY_SECONDS }, (_, s) => s).find((s) => localClock(place, s + 1).day > localClock(place, s).day)!;
  assert.ok(localClock(first, midnightAt(first) + 1).hour < 0.05);
  assert.ok(Math.abs(midnightAt(first) - midnightAt(second)) > HOUR_SECONDS);
  assert.equal(localClock(first, midnightAt(first) + 1 + DAY_SECONDS).day, localClock(first, midnightAt(first) + 1).day + 1);
  assert.deepEqual(clockLines({ day: 0, hour: 14.5 }), ['14:30', 'Day 1']);
});

test('the daily list offers each chore in its hours, once a day', () => {
  const morning = today(NOTHING_PLANNED, 3);
  assert.equal(dueTask(morning, 8)?.chore, 'bask');
  assert.equal(dueTask(morning, 13)?.chore, 'bathe');
  assert.equal(dueTask(morning, 2), null);
  const bathed = ticked(morning, 'bathe');
  assert.equal(dueTask(bathed, 13), null);
  assert.equal(today(bathed, 3), bathed);
  assert.equal(dueTask(today(bathed, 4), 13)?.chore, 'bathe');
  assert.deepEqual(DAILY.map((task) => task.chore), ['bask', 'bathe', 'forage']);
});

interface Day {
  readonly creature: Creature;
  readonly wetSeconds: number;
}

function live(terrain: Terrain, clock: Clock, seconds: number, stranger = FAR_AWAY, start = createCreature(DUNE_SKINK, pointAt(0, 0), EAST, terrain, 5), from = 0): Day {
  let creature = start;
  let wetSeconds = 0;
  for (let t = from; t < from + seconds; t += STEP) {
    creature = stepCreature(creature, { seconds: t, stranger, sounds: [], clockAt: () => clock }, STEP, terrain);
    if (terrain.under(normalize(headOf(creature))).radius < terrain.waterRadius && creature.mind.chore === 'bathe') wetSeconds += STEP;
  }
  return { creature, wetSeconds };
}

test('around midday a skink walks to the shallows, bathes for a while, and ticks it off its list', () => {
  const day = live(POND, { hour: 13, day: 0 }, 120);
  const task = DAILY.find((entry) => entry.chore === 'bathe')!;
  assert.ok(day.creature.mind.routine.done.includes('bathe'), 'bathing was never ticked off');
  assert.ok(day.wetSeconds >= task.seconds * 0.9, `it only bathed for ${day.wetSeconds.toFixed(1)} s`);
  const later = live(POND, { hour: 14, day: 0 }, 60, FAR_AWAY, day.creature, 120);
  assert.ok(later.wetSeconds < 1 || later.creature.mind.chore !== 'bathe', 'it went to bathe a second time the same day');
  const tomorrow = live(POND, { hour: 13, day: 1 }, 5, FAR_AWAY, later.creature, 180);
  assert.equal(tomorrow.creature.mind.routine.day, 1);
  assert.ok(!tomorrow.creature.mind.routine.done.includes('bathe'));
});

test('with no water in reach the skink skips its bath instead of searching forever', () => {
  const day = live(FLAT, { hour: 13, day: 0 }, 10);
  assert.ok(day.creature.mind.routine.done.includes('bathe'));
  assert.equal(day.wetSeconds, 0);
});

test('at night nothing is due, and a stranger rushing in still sends a bathing skink running', () => {
  assert.equal(live(POND, { hour: 2, day: 0 }, 30).creature.mind.routine.done.length, 0);
  const bathing = live(POND, { hour: 13, day: 0 }, 40).creature;
  const intruder: Stranger = { position: headOf(bathing), forward: EAST, speed: 2 };
  assert.equal(live(POND, { hour: 13, day: 0 }, 0.1, intruder, bathing, 40).creature.mind.mood, 'flee');
});
