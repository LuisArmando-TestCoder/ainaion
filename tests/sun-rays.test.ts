/** @central The sun rays below whatever flies run away from the sun and reach only viewers near them. Only the strongest few are drawn, whoever rests on the ground casts none, and a palace is no dimmer than a whale. A whale before the sun can be found from the cheat menu: the crossing it gives is on dry land and in daylight. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { waterDepthAt } from '../src/engine/world/places.ts';
import { buildPlanet, groundUnder } from '../src/engine/world/planet.ts';
import { sunDirection } from '../src/engine/world/sky.ts';
import { groundKindAt } from '../src/engine/world/ground-kind.ts';
import { whaleAt, WHALES } from '../src/engine/world/space-whale.ts';
import { createWhaleHerd } from '../src/engine/world/whale-herd.ts';
import { airOf, beamOf, beamShows, beforeSun, CROSSING, type Flyer, type LandBelow, nextCrossing, strongestBeams, SUN_RAYS } from '../src/engine/world/sun-rays.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const planet = buildPlanet(WORLD_SEED);

test('a beam stands square to the sun and turns smoothly', () => {
  for (const whale of WHALES) {
    let last = beamOf(whaleAt(whale, 0), sunDirection(0));
    for (let seconds = 0.5; seconds < whale.lapSeconds; seconds += 0.5) {
      const sun = sunDirection(seconds);
      const beam = beamOf(whaleAt(whale, seconds), sun);
      assert.ok(Math.abs(dot(beam.aside, sun)) < 1e-9 && Math.abs(dot(beam.across, sun)) < 1e-9 && Math.abs(length(beam.across) - 1) < 1e-9);
      if (length(sub(beam.aside, last.aside)) > 0.2) assert.ok(Math.abs(dot(whaleAt(whale, seconds).heading, sun)) > 0.95);
      last = beam;
    }
  }
});

test('the rays reach only those near the beam', () => {
  const whale = WHALES[0]!;
  const sun = sunDirection(30);
  const beam = beamOf(whaleAt(whale, 30), sun);
  const away = (lengths: number) => sub(sub(beam.from, scale(sun, whale.lengthMetres * 2)), scale(beam.across, whale.lengthMetres * lengths));
  assert.equal(beamShows({ at: beam.from, metres: whale.lengthMetres, share: 1 }, sun, away(0)), SUN_RAYS.strength);
  assert.ok(beamShows({ at: beam.from, metres: whale.lengthMetres, share: 1 }, sun, away(SUN_RAYS.shownWithin[1])) < 1e-12);
});

const HERE = normalize([0.3, 0.8, 0.2]);
const isSand = (place: Vec3): boolean => groundKindAt(planet, place) === 'sand';

test('from any moment there is an open place that sees the largest whale before a low sun', () => {
  for (const now of [0, 200, 700, 1400, 5000]) {
    const crossing = nextCrossing(planet, HERE, now);
    assert.ok(crossing, `none after ${now} s`);
    assert.ok(crossing.seconds >= now + CROSSING.leadSeconds);
    assert.ok(waterDepthAt(planet, crossing.direction) < 0 && isSand(crossing.direction));
    const eye = scale(crossing.direction, groundUnder(planet, crossing.direction).radius + 2);
    const [whale] = createWhaleHerd(planet, eye, crossing.seconds - CROSSING.leadSeconds).whales;
    assert.equal(beforeSun(whaleAt(whale!, crossing.seconds), whale!.lengthMetres, crossing.sun, eye), 1, 'the whale is not before the sun');
    const height = dot(crossing.direction, crossing.sun);
    assert.ok(height > 0.1 && height < 0.25, `the sun stands at ${height}`);
  }
});

test('a whale is before the sun for the viewer it shades, and for nobody aside, behind or in the night', () => {
  const whale = WHALES[0]!;
  const sun = sunDirection(0);
  const pose = whaleAt(whale, 0);
  const seenFrom = (at: Vec3): number => beforeSun(pose, whale.lengthMetres, sun, at);
  const inItsShade = sub(pose.at, scale(sun, 160));
  assert.equal(seenFrom(inItsShade), 1);
  assert.equal(seenFrom(add(inItsShade, scale(normalize(cross(sun, pose.at)), whale.lengthMetres * 1.5))), 0);
  assert.equal(seenFrom(add(pose.at, scale(sun, 160))), 0);
  assert.equal(beforeSun(pose, whale.lengthMetres, scale(sun, -1), add(pose.at, scale(sun, 160))), 0);
});

const LAND: LandBelow = { radius: 1000, metresOver: (at) => length(at) - 1000 };
const flyerAt = (at: Vec3, change: Partial<Flyer> = {}): Flyer => ({ at, heading: [1, 0, 0], back: [0, 0, 1], metres: 20, grain: 0, haze: 0, share: 1, lands: false, which: 0, ...change });
const NOON: Vec3 = [0, 1, 0];

test('only the strongest beams are kept, and the weakest has faded before another takes its place', () => {
  const eye: Vec3 = [0, 1010, 0];
  const crowd = Array.from({ length: SUN_RAYS.beams + 3 }, (_, which) => flyerAt([which * 2, 1100, 0], { which }));
  const kept = strongestBeams(crowd, NOON, eye, LAND);
  assert.deepEqual(kept.map(({ flyer }) => flyer.which), crowd.slice(0, SUN_RAYS.beams).map(({ which }) => which));
  const twins = [...crowd.slice(0, SUN_RAYS.beams), flyerAt([(SUN_RAYS.beams - 1) * 2, 1100, 0], { which: 99 })];
  assert.ok(strongestBeams(twins, NOON, eye, LAND).at(-1)!.shows < 1e-9);
});

test('whoever rests on the ground casts no beam, and neither does anybody at night', () => {
  const eye: Vec3 = [0, 1001, 0];
  const beams = (at: Vec3, sun: Vec3, lands: boolean): number => strongestBeams([flyerAt(at, { lands })], sun, eye, LAND).length;
  assert.equal(beams([0, 1002, 0], NOON, true), 0);
  assert.equal(beams([0, 1060, 0], NOON, true), 1);
  assert.equal(beams([0, 1002, 0], NOON, false), 1);
  assert.equal(beams([0, 1060, 0], [0, -1, 0], false), 0);
});

test('light through a larger flyer gathers as much dust as through one of the measured size, never more', () => {
  const whale = airOf({ metres: SUN_RAYS.measure, haze: 0 });
  const palace = airOf({ metres: SUN_RAYS.measure * 15, haze: 0 });
  assert.ok(Math.abs(whale.dust * SUN_RAYS.measure - palace.dust * SUN_RAYS.measure * 15) < 1e-9);
  assert.deepEqual(airOf({ metres: 60, haze: 0 }), { ...whale });
});
