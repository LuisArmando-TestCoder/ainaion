/** @central A giant's foot never comes down on a tree: on the giants' trail nothing is planted, however many laps they walk, and beside it the woods stand as before. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GIANT, LEG_NAMES } from '../src/engine/life/giant/plan.ts';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { clearanceMetres } from '../src/engine/life/giant/route.ts';
import { keepsOffTrail } from '../src/engine/life/giant/trail.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createGiants, giantRoute } from '../src/engine/physics/giants.ts';
import { createRippleField } from '../src/engine/physics/ripples.ts';
import { GIANT_PRINT } from '../src/engine/world/giant-print.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';

const planet = buildPlanet(WORLD_SEED);
const tree: Vec3 = [0, 1, 0];
const route = giantRoute(planet, tree);
const isOff = keepsOffTrail(route, PLANET.radius);

test('every step of both giants, over two laps, lands on ground kept clear', () => {
  const { each } = createGiants(parseGiant(readFileSync('assets/giant.bin')), planet, tree, createRippleField(), route);
  const steps = Math.ceil((route.metres * 2) / (GIANT.stride * GIANT.height));
  const reach = (GIANT_PRINT.reach - GIANT_PRINT.centreBehind) * GIANT.height;
  for (const giant of each) for (const leg of LEG_NAMES) for (let step = 0; step < steps; step++) assert.ok(!isOff(normalize(giant.footfall(leg, step).at), reach - 1), `${leg} step ${step} can land on a tree`);
});

test('a few metres beside the trail trees may stand again', () => {
  const { up, right } = route.at(100);
  assert.ok(!isOff(up, 0));
  assert.ok([-1, 1].some((side) => isOff(normalize(add(up, scale(right, (side * (clearanceMetres + 3)) / PLANET.radius))), 1)));
});
