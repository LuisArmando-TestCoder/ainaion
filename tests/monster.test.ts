/** @central The monster keeps its errands in order and unhurried, its door leads to the other side of the planet, it passes through whole, and its feet stay planted on dry ground. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { monsterCapsules } from '../src/engine/life/monster-shape.ts';
import { createMonster, stepMonster, type Errand, type Monster } from '../src/engine/life/monster.ts';
import { castsShadow, doorPair, monsterShown, throughDoor } from '../src/engine/physics/monster-door.ts';
import { planetGround } from '../src/engine/physics/simulation.ts';
import { archesNear, gardenDoors, gardenPairNear, nearestPair } from '../src/engine/world/garden-portals.ts';
import { buildPlanet, groundUnder } from '../src/engine/world/planet.ts';
import { crossingOf, PORTAL } from '../src/engine/world/portal.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { PLANET, TERRAIN, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
const terrain = { under: planetGround(planet).under, waterRadius: PLANET.radius + TERRAIN.seaLevel };
const stranger: Vec3 = scale(FIRST_HOME, groundUnder(planet, FIRST_HOME).radius);
const world = { stranger, terrain, through: throughDoor };

const life: Monster[] = [createMonster(stranger, terrain, 3)];
for (let step = 0; step < 60 * 420; step++) life.push(stepMonster(life[life.length - 1]!, world, STEP));

test('it roams, regards the character, opens a door, enters, leaves on the far side and closes it, over and over', () => {
  const order: Errand[] = life.map(({ errand }) => errand).filter((errand, index, all) => errand !== all[index - 1]);
  assert.deepEqual(order.slice(0, 7), ['roam', 'regard', 'summon', 'enter', 'leave', 'close', 'roam']);
  assert.ok(order.lastIndexOf('close') > order.indexOf('close'), `it only crossed once: ${order.join(' ')}`);
});

test('it takes its time: every errand lasts seconds and nothing about it jumps outside a door', () => {
  life.forEach((after, index) => {
    const before = life[index - 1];
    if (!before) return;
    const crossed = before.errand === 'enter' && after.errand === 'leave';
    if (!crossed) assert.ok(distanceBetween(before.at, after.at) < 0.05, `moved ${distanceBetween(before.at, after.at)} m in a step of ${after.errand}`);
    if (!crossed) assert.ok(dot(before.heading, after.heading) > 0.999 && dot(before.face, after.face) > 0.999);
    if (before.door && after.door) assert.ok(Math.abs(before.door.openness - after.door.openness) < 0.01);
    if (before.errand !== after.errand) assert.ok(before.spent > 2, `${before.errand} lasted ${before.spent.toFixed(1)} s`);
  });
});

test('the door leads to the other side of the planet, on dry ground, and is shut before it vanishes', () => {
  const opened = life.filter((after, index) => after.door && !life[index - 1]?.door);
  assert.ok(opened.length >= 2);
  opened.forEach(({ door }) => assert.ok(dot(normalize(door!.here.ground), normalize(door!.there.ground)) < -0.5));
  life.forEach((after, index) => {
    const before = life[index - 1];
    if (before?.door && !after.door) assert.ok(before.door.openness < 0.01);
    assert.ok(length(after.at) > terrain.waterRadius - 0.2, 'it walked into the sea');
  });
});

test('its feet stay put while they carry it and never leave the reach of its legs', () => {
  life.forEach((after, index) => {
    const before = life[index - 1];
    after.feet.forEach((foot, side) => {
      const was = before?.feet[side];
      if (was && was.swing >= 1 && foot.swing >= 1 && after.errand === before.errand) assert.equal(distanceBetween(foot.at, was.at), 0);
      assert.ok(distanceBetween(foot.at, after.at) < 1.1, `a foot trails ${distanceBetween(foot.at, after.at).toFixed(2)} m in ${after.errand}`);
    });
  });
});

test('it fits its door and shows on both sides while it passes', () => {
  const passing = life.filter(({ door, at }) => door && distanceBetween(at, door.here.ground) < 0.6);
  assert.ok(passing.length > 0);
  for (const monster of passing.filter((_, index) => index % 10 === 0)) {
    const tallest = Math.max(...monsterCapsules(monster).flatMap(({ from, to }) => [length(from), length(to)])) - length(monster.at);
    assert.ok(tallest < PORTAL.height - PORTAL.sunk, `${tallest.toFixed(2)} m tall`);
    const [near, far] = monsterShown(monster);
    assert.ok(near && far, `${monster.errand} shows one body`);
    assert.ok(near.some(castsShadow), `nothing on its own side in ${monster.errand}`);
  }
});

test('its door is the portal in play when it is the nearest one, and lets nobody through until it is open', () => {
  const monster = life.find(({ door }) => door && door.openness > 0.3 && door.openness < 0.9)!;
  const pair = doorPair(monster.door!);
  const doors = gardenDoors(WORLD_SEED);
  const here = pair.near.origin;
  assert.equal(nearestPair(here, [gardenPairNear(doors, here), pair]), pair);
  assert.equal(archesNear(doors, here, pair)[0], pair.near);
  const { ground, facing } = monster.door!.here;
  const beside = (metres: number): Vec3 => [ground[0] + facing[0] * metres, ground[1] + facing[1] * metres, ground[2] + facing[2] * metres];
  assert.equal(crossingOf(pair, beside(0.2), beside(-0.2)), null);
  assert.ok(crossingOf(doorPair({ ...monster.door!, openness: 1 }), beside(0.2), beside(-0.2)));
});
