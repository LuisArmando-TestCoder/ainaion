import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBody, stepBody, traction, type CreatureBody } from '../src/engine/life/creature-body.ts';
import { createCreature, headOf, stepCreature } from '../src/engine/life/creature.ts';
import { legFrame, reachOf } from '../src/engine/life/limb-motor.ts';
import { calmMind, think, type Senses, type Stranger } from '../src/engine/life/mind.ts';
import type { Terrain } from '../src/engine/life/pathfinding.ts';
import { createPopulation, HERD } from '../src/engine/life/population.ts';
import { MIDNIGHT } from '../src/engine/life/routine.ts';
import { DUNE_SKINK, type Species } from '../src/engine/life/species.ts';
import { distanceBetween, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { surfaceRadius, buildPlanet } from '../src/engine/world/planet.ts';
import { PLANET, TERRAIN, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { EAST, FLAT, NORTH, pointAt, shapedTerrain } from './support/terrains.ts';

const STEP = 1 / 60;
const FAR_AWAY: Stranger = { position: pointAt(200, 200), forward: EAST, speed: 0 };

interface LimbRecord {
  readonly worstStretch: number;
  readonly gripSlip: number;
  readonly meanTraction: number;
  readonly hanging: number;
}

const OVERSTRETCH = 1 + 1e-9;
const HANGING_HEIGHT = 0.01;
const MOST_HANGING = 0.02;

function heightAbove(terrain: Terrain, point: Vec3): number {
  return Math.hypot(...point) - terrain.under(normalize(point)).radius;
}

function circling(species: Species, terrain: Terrain, speed: number, seconds: number): LimbRecord {
  let body: CreatureBody = createBody(species, pointAt(0, 0), EAST, terrain);
  let worstStretch = 0;
  let gripSlip = 0;
  let tractionSum = 0;
  let hanging = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const toward = sub(pointAt(Math.cos(i * STEP * 0.3) * 30, Math.sin(i * STEP * 0.3) * 30), body.spine[0]);
    const next = stepBody(species, body, { toward, speed }, STEP, terrain);
    next.legs.forEach((leg, index) => {
      const before = body.legs[index];
      if (leg.gripping && heightAbove(terrain, leg.foot) > HANGING_HEIGHT) hanging++;
      if (before.gripping && leg.gripping) gripSlip = Math.max(gripSlip, distanceBetween(before.foot, leg.foot));
      worstStretch = Math.max(worstStretch, distanceBetween(leg.foot, legFrame(species, next.spine, leg).hip) / reachOf(species));
    });
    tractionSum += traction(next);
    body = next;
  }
  return { worstStretch, gripSlip, meanTraction: tractionSum / steps, hanging: hanging / (steps * body.legs.length) };
}

const DUNES = shapedTerrain(({ east, north }) => 0.8 * Math.sin(east * 0.45) * Math.cos(north * 0.3) + 0.25 * Math.sin(north * 1.3));

for (const [mood, speed] of Object.entries(DUNE_SKINK.speeds)) {
  for (const [name, terrain] of [['flat ground', FLAT], ['dunes', DUNES]] as const) {
    test(`limbs never overstretch and grips hold while moving to ${mood} on ${name}`, () => {
      const record = circling(DUNE_SKINK, terrain, speed, 20);
      assert.ok(record.worstStretch <= OVERSTRETCH, `a foot reached ${record.worstStretch.toFixed(3)} of the leg's length`);
      assert.ok(record.hanging <= MOST_HANGING, `${(record.hanging * 100).toFixed(1)}% of gripping feet hang above the ground`);
      assert.equal(record.gripSlip, 0, 'a gripping foot slid');
      assert.ok(record.meanTraction >= 0.5, `only ${record.meanTraction.toFixed(2)} of the feet grip on average`);
    });
  }
}

function senses(overrides: Partial<Senses>): Senses {
  return { seconds: 10, position: pointAt(0, 0), arrived: false, stranger: FAR_AWAY, sounds: [], clock: MIDNIGHT, wet: false, findWater: () => null, ...overrides };
}

test('a resting creature hears a footstep in range and goes to look from a shy distance', () => {
  const sound = { position: pointAt(10, 0), loudness: 1 };
  const mind = think(DUNE_SKINK, calmMind(0), senses({ sounds: [sound] }), createRng(1));
  assert.equal(mind.mood, 'investigate');
  assert.ok(mind.goal);
  assert.ok(Math.abs(distanceBetween(mind.goal, sound.position) - DUNE_SKINK.curiosityDistance) < 1e-6);
  assert.deepEqual(mind.lookAt, sound.position);
});

test('a sound beyond hearing range is ignored', () => {
  const sound = { position: pointAt(DUNE_SKINK.hearingRange * 0.5 + 1, 0), loudness: 0.5 };
  assert.notEqual(think(DUNE_SKINK, calmMind(0), senses({ sounds: [sound] }), createRng(1)).mood, 'investigate');
});

test('a creature already pursuing something ignores new sounds', () => {
  const first = think(DUNE_SKINK, calmMind(0), senses({ sounds: [{ position: pointAt(10, 0), loudness: 1 }] }), createRng(1));
  const second = think(DUNE_SKINK, first, senses({ sounds: [{ position: pointAt(0, -6), loudness: 1 }] }), createRng(1));
  assert.equal(second, first);
});

test('a stranger rushing close makes the creature flee away from them', () => {
  const stranger: Stranger = { position: pointAt(-2, 0), forward: EAST, speed: 1.2 };
  const mind = think(DUNE_SKINK, calmMind(0), senses({ stranger }), createRng(1));
  assert.equal(mind.mood, 'flee');
  assert.ok(mind.goal && distanceBetween(mind.goal, stranger.position) > DUNE_SKINK.safeDistance);
});

test('a creature walks to the sound it heard and then watches it from a shy distance', () => {
  const sound = { position: pointAt(12, 3), loudness: 1 };
  let creature = createCreature(DUNE_SKINK, pointAt(0, 0), NORTH, FLAT, 3);
  let t = 0;
  for (; t < 30 && creature.mind.mood !== 'watch'; t += STEP) creature = stepCreature(creature, { seconds: t, stranger: FAR_AWAY, sounds: t < STEP ? [sound] : [] }, STEP, FLAT);
  assert.equal(creature.mind.mood, 'watch', 'never settled to watch the sound');
  const distance = distanceBetween(headOf(creature), sound.position);
  assert.ok(Math.abs(distance - DUNE_SKINK.curiosityDistance) < DUNE_SKINK.arriveDistance * 1.5, `stopped ${distance.toFixed(2)} m from the sound`);
  assert.deepEqual(creature.mind.lookAt, sound.position);
});

test('limbs never overstretch on the real planet', () => {
  const planet = buildPlanet(WORLD_SEED);
  const terrain: Terrain = { under: (direction) => ({ radius: surfaceRadius(planet, direction) }), waterRadius: PLANET.radius + TERRAIN.seaLevel };
  const start = normalize([0.3, 0.8, 0.5]);
  let body = createBody(DUNE_SKINK, start, normalize([1, 0, -0.6]), terrain);
  let worst = 0;
  for (let i = 0; i < 600; i++) {
    body = stepBody(DUNE_SKINK, body, { toward: body.heading, speed: DUNE_SKINK.speeds.flee }, STEP, terrain);
    body.legs.forEach((leg) => (worst = Math.max(worst, distanceBetween(leg.foot, legFrame(DUNE_SKINK, body.spine, leg).hip) / reachOf(DUNE_SKINK))));
  }
  assert.ok(worst <= OVERSTRETCH, `a foot reached ${worst.toFixed(3)} of the leg's length`);
});

test('the same seed replays the same herd', () => {
  const positions = (): Vec3[] => {
    const herd = createPopulation(DUNE_SKINK, 11, pointAt(0, 0), FLAT);
    for (let t = 0; t < 5; t += STEP) herd.step({ seconds: t, stranger: FAR_AWAY, sounds: [] }, STEP, FLAT);
    return herd.creatures().map(headOf);
  };
  assert.deepEqual(positions(), positions());
});

test('a being high above or deep below the ground keeps its one animal and does not get a new one in every step', () => {
  for (const metres of [-300, 400]) {
    const ground = pointAt(0, 0);
    const position = scale(ground, 1 + metres / length(ground));
    const herd = createPopulation(DUNE_SKINK, 11, position, FLAT);
    const placed = herd.creatures().map(headOf);
    for (let t = 0; t < 1; t += STEP) herd.step({ seconds: t, stranger: { ...FAR_AWAY, position }, sounds: [] }, STEP, FLAT);
    herd.creatures().forEach((creature, index) => assert.ok(distanceBetween(headOf(creature), placed[index]) < DUNE_SKINK.speeds.flee * 2, `placed anew at ${metres} m`));
  }
});

test('an animal too far off to be met rests until the being comes near', () => {
  const ground = pointAt(0, 0);
  const at = (metres: number): Vec3 => scale(ground, 1 + metres / length(ground));
  const herd = createPopulation(DUNE_SKINK, 11, at(HERD.wakesWithin * 2), FLAT);
  const stepBeside = (position: Vec3): void => herd.step({ seconds: STEP, stranger: { ...FAR_AWAY, position }, sounds: [] }, STEP, FLAT);
  const resting = herd.creatures();
  stepBeside(at(HERD.wakesWithin * 2));
  assert.equal(herd.awake().length, 0);
  herd.creatures().forEach((creature, index) => assert.equal(creature, resting[index], 'a resting animal was stepped'));
  stepBeside(at(0));
  assert.deepEqual(herd.awake(), herd.creatures());
  resting.forEach((creature) => assert.ok(!herd.creatures().includes(creature), 'an animal within reach still rests'));
});

test('a herd stays where it was when the being leaves for another place, and is found again on return', () => {
  const home = pointAt(0, 0);
  const beyondThePortal = pointAt(0.4, 0.2);
  const herd = createPopulation(DUNE_SKINK, 11, home, FLAT);
  const standingAt = (position: Vec3, seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) herd.step({ seconds: t, stranger: { ...FAR_AWAY, position }, sounds: [] }, STEP, FLAT);
  };
  const nearTo = (place: Vec3): number => herd.creatures().filter((creature) => distanceBetween(headOf(creature), place) < HERD.strayDistance).length;
  standingAt(home, 1);
  assert.equal(nearTo(home), HERD.count);
  standingAt(beyondThePortal, 3);
  assert.equal(nearTo(home), HERD.count, 'the first herd left when the being did');
  assert.equal(nearTo(beyondThePortal), HERD.count, 'no herd met the being on the far side');
  const leftBehind = herd.creatures().slice(0, HERD.count).map(headOf);
  standingAt(home, STEP);
  herd.creatures().slice(0, HERD.count).forEach((creature, index) => {
    assert.ok(distanceBetween(headOf(creature), leftBehind[index]) < 0.5, 'the herd was replaced on return');
  });
});
