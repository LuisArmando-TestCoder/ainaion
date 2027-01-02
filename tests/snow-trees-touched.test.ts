/** @central Holds the trees of the snow thicket to what is drawn of them: they stand where the card scatters them, a hand meets trunk and boughs where they are seen, leaves hold nobody, and whoever walks at a trunk stops before it at a light cost. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createSolidFlesh } from '../src/engine/mesh/index.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation, withFeltBuildings } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { worldOfFrame } from '../src/engine/world/bridges/index.ts';
import { tangentBasis } from '../src/engine/world/garden-sites.ts';
import { allStanding, buildPlanet, createSnowStands, FIRM_SNOW_TREES, SNOW_WILD_SOLIDS, type StandingSolid, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { missedOn, placesOn } from './support/drawn-places.ts';
import { SOLID_TRIANGLES, trianglesOf } from './support/solid-triangles.ts';

const TICK = 1 / 60;
const PLACES = 40;
const ROUND = 24;
const CLEAR = 0.2;
const MOST_ASKED = 30_000;
const IN_THE_THICKET: Vec3 = normalize([-62.3, 263.8, -354.2]);

const planet = buildPlanet(WORLD_SEED);
const thicket = createSnowStands(planet, WORLD_SEED);
const standing = allStanding([thicket]);
const tally = { triangles: 0 };
const flesh = createSolidFlesh(SNOW_WILD_SOLIDS, standing.near, tally);
const groundAt = (direction: Vec3): number => surfaceRadius(planet, direction);
const land = withFeltBuildings(
  { sea: 0, under: (direction) => ({ radius: Math.max(groundAt(direction), standing.topAt(direction)) }), freeAt: flesh.outside, wood: { isPost: () => false, holds: (point) => flesh.outside(point, 1e-4) < 0 } },
  { isFelt: () => true, topAt: standing.topAt, floorAt: groundAt },
);
const [east, north] = tangentBasis(IN_THE_THICKET);
const everything = Array.from({ length: ROUND * ROUND }, (_, nth) => {
  const [x, y] = [nth % ROUND, Math.floor(nth / ROUND)].map((step) => ((step - ROUND / 2) * 8) / groundAt(IN_THE_THICKET)) as [number, number];
  return normalize(add(IN_THE_THICKET, add(scale(east, x), scale(north, y))));
}).flatMap(thicket.near);

for (const kind of FIRM_SNOW_TREES) {
  const tree = everything.find((one) => one.kind === kind) as StandingSolid & { readonly size: number };
  const placeOf = (spot: Vec3): Vec3 => worldOfFrame(tree, scale(spot, tree.size));
  const { parts } = SNOW_WILD_SOLIDS[kind];

  test(`a hand meets the trunk and the boughs of the ${kind} where they are drawn, and no leaf`, () => {
    const drawn = { mesh: trianglesOf({ ...SNOW_WILD_SOLIDS[kind], parts: parts.filter(({ matter }) => matter === 'bark') }), ...SOLID_TRIANGLES };
    const places = placesOn(drawn, PLACES, diceOf(WORLD_SEED, 5)).filter(({ at: [, high] }) => high > 0.05);
    assert.deepEqual(missedOn(drawn, places, (at, within) => flesh.outside(placeOf(at), within)).map(({ at }) => at), []);
    const tips = parts.filter(({ matter }) => matter === 'leaf').map(({ shape: { rings } }) => placeOf(rings.at(-1)!.at));
    assert.ok(tips.some((tip) => flesh.outside(tip, 1) > CLEAR));
  });

  test(`whoever walks at the ${kind} stops before its trunk`, () => {
    for (const way of [tree.ahead, scale(tree.ahead, -1), cross(tree.up, tree.ahead)]) {
      const start = normalize(add(tree.foot, scale(way, 1.6)));
      const from = scale(start, land.under(start).radius);
      const simulation = createSimulation(land, from, normalize(tangentPart(sub(tree.foot, from), start)), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createTouching([createBracing(), createFending(), createBrushing()]));
      for (let tick = 0; tick < 120; tick++) {
        const before = tally.triangles;
        simulation.step({ forward: 1, turn: 0 }, TICK);
        assert.ok(tally.triangles - before < MOST_ASKED, `${tally.triangles - before} triangles in one step`);
        const { position } = simulation.walker();
        assert.ok(distanceBetween(scale(normalize(position), length(tree.foot)), tree.foot) > 0.2);
      }
    }
  });
}

test('every thing of the thicket stands on the ground, and each is found from wherever it can be touched', () => {
  const ways = [tangentBasis(everything[0]!.up)[0], tangentBasis(everything[0]!.up)[1]];
  everything.slice(0, 40).forEach((one) => {
    assert.ok(Math.abs(length(one.foot) - groundAt(one.up)) < 1e-6 && Math.abs(dot(one.ahead, one.up)) < 1e-9);
    ways.forEach((way) => assert.ok(thicket.near(add(one.foot, scale(way, 2))).some(({ foot }) => distanceBetween(foot, one.foot) < 1e-9)));
  });
});
