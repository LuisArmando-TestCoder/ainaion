/** @central Holds the fences and log steps of the trails over the ranges to what is drawn: a hand meets a post and a rail where it is seen, a foot stands on a log and not in it, and whoever walks along the trail climbs it in light steps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createTrailFlesh } from '../src/engine/mesh/index.ts';
import { trailWorks } from '../src/engine/mesh/mountain-works.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation, type Ground, withFeltBuildings } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { worldOfFrame } from '../src/engine/world/bridges/index.ts';
import { buildPlanet, createFences, PLANET, SIERRA_TRAIL, sierraTrails, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { missedOn, placesOn } from './support/drawn-places.ts';

const PLACES = 60;
const TICK = 1 / 60;
const MOST_ASKED = 20_000;

const planet = buildPlanet(WORLD_SEED);
const trails = sierraTrails(planet);
const [trail] = trails;
const tally = { triangles: 0 };
const flesh = createTrailFlesh(trails, tally);
const fences = createFences(planet, trails);
const inWorld = (at: Vec3): Vec3 => worldOfFrame({ ...trail!.sierra, foot: scale(trail!.sierra.up, PLANET.radius) }, at);

test('a hand meets the fence and the logs of a trail where they are drawn', () => {
  const drawn = { mesh: trailWorks(trail!), floats: WORK_VERTEX_FLOATS, normalAt: 3 };
  const missed = missedOn(drawn, placesOn(drawn, PLACES, diceOf(WORLD_SEED, 9)), (at, within) => flesh.outside(inWorld(at), within));
  assert.deepEqual(missed.map(({ at }) => at), []);
});

test('a foot stands on a log and not in it', () => {
  for (const [from, to] of trail!.logs.slice(0, 20)) {
    const middle = normalize(inWorld(scale(add(from, to), 0.5)));
    const over = fences.floorAt(middle) - surfaceRadius(planet, middle);
    assert.ok(over > 0.06 && over < 0.1, `${over.toFixed(3)} m`);
  }
});

test('whoever walks up the trail climbs it past its fences, in light steps', () => {
  const { points } = trail!.path;
  const ground = withFeltBuildings(
    { sea: 0, under: (direction) => ({ radius: Math.max(surfaceRadius(planet, direction), fences.topAt(direction)) }), freeAt: flesh.outside, wood: { isPost: () => false, holds: (point) => flesh.outside(point, 1e-4) < 0 } } satisfies Ground,
    { isFelt: () => true, topAt: fences.topAt, floorAt: (direction) => Math.max(surfaceRadius(planet, direction), fences.floorAt(direction)) },
  );
  const [start, onward] = [points[14]!, points[18]!];
  const simulation = createSimulation(ground, start, sub(onward, start), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createTouching([createFending(), createBracing(), createBrushing()]));
  const asked = Array.from({ length: 180 }, () => {
    const before = tally.triangles;
    simulation.step({ forward: 1, turn: 0 }, TICK);
    return tally.triangles - before;
  });
  const { position } = simulation.walker();
  assert.ok(distanceBetween(normalize(position), start) * PLANET.radius > 2, 'the trail is shut');
  assert.ok(length(position) - surfaceRadius(planet, normalize(position)) < SIERRA_TRAIL.logThick * 2);
  assert.ok(Math.max(...asked.slice(1)) < MOST_ASKED, `one step looks at ${Math.max(...asked)} triangles`);
});
