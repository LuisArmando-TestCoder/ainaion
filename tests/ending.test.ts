/** @central The ending runs in one direction: at the heart of the tree the controls stop, light covers the wake-up far away, and the being finds the Wendigo by itself, stays beside it and crosses every door it crosses. Only picking another place in the menu gives the controls back. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEnding, ENDING, farAwayWay } from '../src/app/ending.ts';
import { keepingOff } from '../src/engine/life/companion.ts';
import { createMonster, MONSTER, risingAt, stepMonster, type Errand } from '../src/engine/life/monster.ts';
import { findPath } from '../src/engine/life/pathfinding.ts';
import { distanceBetween, dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { arrivalBeyond, carriedWalker } from '../src/engine/physics/gateway.ts';
import { doorPair, throughDoor } from '../src/engine/physics/monster-door.ts';
import { planetGround } from '../src/engine/physics/simulation.ts';
import { createWalker, stepWalker } from '../src/engine/physics/walker.ts';
import { gardenDoors } from '../src/engine/world/garden-portals.ts';
import { treeSiteNear } from '../src/engine/world/glow-tree.ts';
import { meadowHomeNear, pastureOf } from '../src/engine/world/home.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const RUNNING_AWAY = { forward: 3, turn: 1 };
const planet = buildPlanet(WORLD_SEED);
const ground = planetGround(planet);
const terrain = { under: ground.under, waterRadius: ground.sea! };
const { base, up } = treeSiteNear(meadowHomeNear(FIRST_HOME, pastureOf(planet)), ground);
const keptOff = gardenDoors(WORLD_SEED).map(({ portal }) => ({ at: portal.origin, metres: 3 }));

interface Moment {
  readonly phase: string;
  readonly light: number;
  readonly apart: number;
  readonly errand: Errand;
  readonly at: Vec3;
  readonly speed: number;
}

function played(seed: number, minutes: number): { readonly moments: readonly Moment[]; readonly crossings: number; readonly doors: number } {
  let walker = createWalker(up, [1, 0, 0], ground);
  let friend = createMonster(walker.position, terrain, seed);
  let isFriend = false;
  let [crossings, doors] = [0, 0];
  const simulation = { walker: () => walker, monster: () => friend, befriend: (at: Vec3) => { friend = risingAt(friend, at, walker.position); isFriend = true; } };
  const ending = createEnding({ heart: base, simulation, terrain, keptOff, wakeAt: (direction, facing) => { walker = createWalker(direction, facing, ground); } });
  const moments: Moment[] = [];
  for (let step = 0; step < minutes * 60 * 60; step++) {
    ending.step(STEP);
    const before = walker.position;
    walker = stepWalker(walker, ending.intent(RUNNING_AWAY, STEP), STEP, ground, ground.sea).state;
    const errand = friend.errand;
    friend = stepMonster(friend, { stranger: walker.position, terrain, isFriend, through: throughDoor }, STEP);
    if (errand === 'enter' && friend.errand === 'leave') doors += 1;
    const arrival = friend.door && arrivalBeyond(doorPair(friend.door), before, walker);
    if (arrival) [walker, crossings] = [carriedWalker(walker, arrival.passage), crossings + 1];
    moments.push({ phase: ending.phase(), light: ending.light(), apart: distanceBetween(walker.position, friend.at), errand: friend.errand, at: walker.position, speed: walker.speed });
  }
  return { moments, crossings, doors };
}

const runs = [3, 5].map((seed) => played(seed, 9));

test('the light covers the moment he is taken elsewhere, and it never flickers', () => {
  runs.forEach(({ moments }) => moments.slice(1).forEach((now, index) => {
    const before = moments[index]!;
    assert.ok(Math.abs(now.light - before.light) < 0.02, 'the light jumped');
    if (before.phase === 'taken' && now.phase === 'led') {
      assert.equal(before.light, 1);
      assert.ok(dot(normalize(now.at), normalize(base)) < -0.5, 'he woke near the tree');
    }
  }));
});

test('he never answers to the controls again', () => {
  runs.forEach(({ moments }) => {
    assert.ok(moments.every(({ phase }) => phase !== 'free'));
    moments.filter(({ phase }) => phase === 'taken').forEach(({ speed }) => assert.equal(speed, 0));
  });
});

test('he finds the Wendigo, stays at its side and goes through every door after it', () => {
  runs.forEach(({ moments, crossings, doors }) => {
    const found = moments.findIndex(({ phase, apart }) => phase === 'led' && apart < 3);
    assert.ok(found > 0 && found < 2.5 * 60 * 60, `found after ${(found / 60).toFixed(0)} s`);
    assert.ok(doors >= 2 && crossings >= doors - 1, `${crossings} crossings for ${doors} doors`);
    moments.slice(found).filter(({ errand }) => errand === 'roam' || errand === 'regard' || errand === 'summon').forEach(({ apart }) => assert.ok(apart < 5, `${apart.toFixed(1)} m apart`));
    assert.ok(moments.slice(found).every(({ errand }) => errand !== 'sink'), 'it left him');
    assert.ok(moments.slice(found).every(({ at }) => length(at) > terrain.waterRadius - 0.3), 'he walked into the water');
  });
});

test('there is a way to walk between where he wakes and where the Wendigo rises, however the search begins', () => {
  const way = farAwayWay(base, terrain);
  assert.ok(distanceBetween(way[0]!, way[way.length - 1]!) >= ENDING.wayMetres);
  way.slice(1).forEach((next, index) => assert.ok(findPath(terrain, { from: way[index]!, to: next, maxSlope: 0.9 }).reaches || distanceBetween(way[index]!, next) > 24));
});

test('his paths go around a portal that is not the Wendigo’s, and a stranger still startles it', () => {
  const far = farAwayWay(base, terrain);
  const [from, to] = [far[0]!, far[1]!];
  const middle = findPath(terrain, { from, to, maxSlope: 0.9 }).waypoints[0]!;
  const block = normalize([(middle[0] + to[0]) / 2, (middle[1] + to[1]) / 2, (middle[2] + to[2]) / 2]);
  const around = findPath(keepingOff(terrain, [{ at: block.map((axis) => axis * length(from)) as unknown as Vec3, metres: 3 }], from), { from, to, maxSlope: 0.9 });
  assert.ok(around.waypoints.length > 2, 'it walked straight through');
  const roaming = { ...createMonster(from, terrain, 1), errand: 'roam' as const, spent: 1 };
  const world = { stranger: to, terrain, through: throughDoor };
  const beside = { ...world, stranger: roaming.at };
  assert.ok(MONSTER.startlesWithin > 0);
  assert.notEqual(stepMonster(roaming, beside, STEP).errand, 'roam');
  assert.equal(stepMonster(roaming, { ...beside, isFriend: true }, STEP).errand, 'roam');
});
