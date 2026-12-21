import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, type Vec3 } from '../src/engine/math/vec3.ts';
import { startDirection } from '../src/engine/physics/simulation.ts';
import { HOME, meadowHomeNear, pastureOf, type Pasture } from '../src/engine/world/home.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { sunDirection } from '../src/engine/world/sky.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const ORIGIN: Vec3 = [0, 1, 0];
const metresApart = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;
const greenBeyond = (metres: number, dry = true): Pasture => ({ meadow: (direction) => (metresApart(direction, ORIGIN) >= metres ? 1 : 0), dry: () => dry });

test('a start already deep in grass stays where it is', () => {
  assert.deepEqual(meadowHomeNear(ORIGIN, greenBeyond(0)), ORIGIN);
});

test('a start in the sand moves to the nearest grass, far enough in to be surrounded by it', () => {
  const home = meadowHomeNear(ORIGIN, greenBeyond(60));
  const walked = metresApart(home, ORIGIN);
  assert.ok(walked >= 60 + HOME.insideMetres - 1e-6 && walked <= 60 + HOME.insideMetres + HOME.ringMetres);
});

test('with no reachable dry grass the start is left alone', () => {
  assert.deepEqual(meadowHomeNear(ORIGIN, greenBeyond(60, false)), ORIGIN);
  assert.deepEqual(meadowHomeNear(ORIGIN, greenBeyond(10 * HOME.rings * HOME.ringMetres)), ORIGIN);
});

test('the real world starts the being in a dry meadow a short walk from the old desert start', () => {
  const pasture = pastureOf(buildPlanet(WORLD_SEED));
  const desert = startDirection(sunDirection(0));
  const home = meadowHomeNear(desert, pasture);
  assert.ok(pasture.meadow(home) >= HOME.greenest);
  assert.ok(pasture.dry(home));
  assert.ok(metresApart(home, desert) <= HOME.rings * HOME.ringMetres);
});
