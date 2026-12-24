/** @central Whatever place the menu offers exists somewhere on the planet, so the search for it never gives up: from open sea, desert or snow it finds the nearest one, however far away. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEnding } from '../src/app/ending.ts';
import { SWIM } from '../src/engine/anim/index.ts';
import { distanceBetween, dot, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, clearOfGrounds, createForest, FOREST, GREAT_SHIP, landingAt, nearestLanding, nearestMossyWood, nearestPlace, nextEveningView, PLACES, PLANET, SEA_RADIUS, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const planet = buildPlanet(WORLD_SEED);
const isClear = clearOfGrounds(planet);
const spotsAround = (count: number): readonly Vec3[] => Array.from({ length: count }, (_, index) => {
  const height = 1 - (2 * (index + 0.5)) / count;
  const ring = Math.sqrt(1 - height * height);
  return [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
});
const metresApart = (one: Vec3, other: Vec3): number => Math.acos(Math.min(1, dot(one, other))) * PLANET.radius;

test('every kind of ground is found from anywhere on the planet', () => {
  for (const from of spotsAround(40)) for (const place of PLACES) assert.ok(nearestPlace(planet, place, from, SWIM.depth), `no ${place} from ${from}`);
});

test('the great ship finds level ground from anywhere, even from the middle of the sea', () => {
  const world = { isFree: isClear, isOpenWay: () => true, groundRadius: (direction: Vec3) => surfaceRadius(planet, direction), seaRadius: SEA_RADIUS };
  const spots = spotsAround(400);
  const found = spots.map((from) => nearestLanding(world, from, GREAT_SHIP.room, 16));
  found.forEach((landing, index) => {
    assert.ok(landing && !landing.isWater, `no landing from ${spots[index]}`);
    assert.ok(landingAt(world, landing.direction, GREAT_SHIP.room, false));
    assert.ok(metresApart(landing.direction, spots[index]!) >= 16);
  });
  assert.ok(found.some((landing, index) => metresApart(landing!.direction, spots[index]!) > 80), 'some ground lies farther than the ship used to look');
});

test('the way to the mossy wood leads to the nearest one, though no tree there has grown yet', () => {
  const grown = createForest(planet, isClear);
  const mossy = [...grown.plotsFrom([0, 1, 0])].filter(({ trees }) => trees.filter(({ kind }) => kind === 'leaner').length >= FOREST.mossyWoodLeaners);
  for (const from of spotsAround(8)) {
    const found = nearestMossyWood(createForest(planet, isClear), from)!;
    const nearest = mossy.reduce((best, plot) => (dot(plot.middle, from) > dot(best.middle, from) ? plot : best));
    assert.ok(distanceBetween(found, nearest.middle) * PLANET.radius < 6);
  }
});

test('an evening whose places are all taken gives way to the next one, never to a refusal', () => {
  let asked = 0;
  const now = 500;
  const first = nextEveningView(planet, now, () => true)!;
  const later = nextEveningView(planet, first.seconds, (direction) => (asked++, metresApart(direction, first.at) > 200))!;
  assert.ok(asked > 0 && first.seconds >= now && later.seconds >= first.seconds);
  assert.ok(metresApart(later.at, first.at) > 200);
});

test('whoever picks a place after the ending has begun is let go', () => {
  const heart = scale(normalize([0, 1, 0]), PLANET.radius);
  const still = { position: heart, forward: [1, 0, 0] };
  const ending = createEnding({ heart, simulation: { walker: () => still, monster: () => still, befriend: () => undefined } as never, terrain: { under: () => ({ radius: PLANET.radius, normal: [0, 1, 0] }), waterRadius: 0 } as never, keptOff: [], wakeAt: () => undefined });
  ending.step(1 / 60);
  assert.equal(ending.phase(), 'taken');
  ending.release();
  assert.equal(ending.phase(), 'free');
  assert.equal(ending.light(), 0);
  assert.deepEqual(ending.intent({ forward: 1, turn: 0 }, 1 / 60), { forward: 1, turn: 0 });
});
