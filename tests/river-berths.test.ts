/** @central Every boat that waits on a river or on the lake under the plateau lies where a boat can lie: with the bow on a shore and water behind it, off the trail, clear of bridges and of the falls. And every river of the world starts as a thread and can be heard. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { RIVER_MESH, riverBody } from '../src/engine/mesh/river-mesh.ts';
import { banksOf, directionIn } from '../src/engine/world/rivers/index.ts';
import { CAVE_RIVER, clearOfBerths, buildPlanet, createWoods, surfaceRadius, fallsAmong, lakeBoat, listenToRivers, openWaterOf, planCave, planGallery, RIFT_RIVER, riverBoats, ROOT_SPACE, runningIn, shapeCave, WORLD_SEED } from '../src/engine/world/index.ts';
import { STILL, steerIntent } from '../src/app/steering.ts';
import { createBoating, createCaverns, createHighland, createSimulation, flowingWorld, type Ground, withHighland } from '../src/engine/physics/index.ts';
import { caveSpace } from '../src/engine/world/cave/cave-space.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { lotuses } from '../src/engine/world/roots/light-tree.ts';
import { ROUTE } from '../src/engine/world/roots/far-cave.ts';
import { FAR_LAKE } from '../src/engine/world/roots/cave-rivers.ts';
import { BOATS_BY, riverBerths } from '../src/engine/world/roots/cave-berths.ts';
import { farFloor } from '../src/engine/world/roots/far-cave.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const { rivers, trails } = VOLUNA_OF_THE_WORLD;
const space = rootSpace({ foot: scale(RIFT_OF_THE_WORLD.up, 1000), inward: RIFT_OF_THE_WORLD.inward });
const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const highland = createHighland(space, (up) => surfaceRadius(planet, up), undefined, openWaterOf(planet));
const HULL = 2.4;
const berths = riverBoats(rivers!, WORLD_SEED);
const along = (up: Vec3, bow: Vec3, metres: number, radius: number): Vec3 => normalize(add(scale(up, radius), scale(bow, metres)));

test('most rivers have a boat, beached with the bow ashore and the stern by the water', () => {
  assert.ok(berths.length >= 2);
  for (const { up, bow, radius } of berths) {
    const bankAt = (metres: number): number => rivers!.riverAt(along(up, bow, metres, radius!), WORLD_SEED)!.toBank;
    assert.ok(bankAt(HULL) > 0.3, 'the bow is not ashore');
    assert.ok(bankAt(-HULL) < 0, 'the stern is not by the water');
  }
});

test('no boat waits on a bridge, on the trail or within the pull of a fall', () => {
  for (const { up, radius } of berths) {
    assert.ok(trails!.isClearOfBridges(up, 6, WORLD_SEED));
    const at = scale(up, radius!);
    assert.ok(rivers!.fallsOf(WORLD_SEED).every(({ lip }) => distanceBetween(lip, at) > 20));
  }
});

test('nothing that grows by a river grows through a boat', () => {
  const isOff = clearOfBerths(berths);
  for (const { up } of berths) assert.ok(!isOff(up, 0));
  const woods = createWoods(buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD), { isClear: isOff, pathMetres: () => Infinity });
  for (const { up, radius } of berths) assert.ok(!banksOf(rivers!, WORLD_SEED).some((grown) => distanceBetween(grown.up, up) * radius < 3 && isOff(grown.up, 0)) && woods.trunkAt(up) === undefined);
});

test('the boat of the lake lies ashore, clear of the lotuses and of the way', () => {
  const { up, bow, radius } = lakeBoat(space);
  assert.ok(Math.abs(radius! - ROOT_SPACE.radius - FAR_LAKE.level) < 1e-6);
  const [x, , z] = space.localOf(scale(up, radius!));
  const [stern, , sternZ] = space.localOf(scale(along(up, bow, -HULL, radius!), radius!));
  assert.ok(CAVE_RIVER.toBank(x, z) > 0 && CAVE_RIVER.toBank(stern, sternZ) < 0);
  assert.ok(ROUTE.spots.every(({ at }) => Math.hypot(at[0] - x, at[1] - z) > 4));
  assert.ok(lotuses().every(({ at }) => Math.hypot(at[0] - x, at[2] - z) > HULL + 0.6));
});

test('a river of the open land wells up as a rill one can step over and is a river soon after', () => {
  for (const line of rivers!.netOf(WORLD_SEED).lines) {
    assert.ok(line[0]!.half < 1.1 && line[0]!.deep < 0.6);
    assert.ok(line[30]!.half > line[0]!.half * 1.25);
    assert.ok(line[0]!.level > line.at(-1)!.level + 14);
  }
});

test('the water under the plateau is heard like every river, but only once it is there', () => {
  let isLaid = false;
  const waters = [rivers!.running(WORLD_SEED), ...[CAVE_RIVER, RIFT_RIVER].map((course) => runningIn({ ...course, isLaid: () => isLaid }, space.worldOf))];
  const falls = fallsAmong(waters);
  const above = rivers!.fallsOf(WORLD_SEED).length;
  assert.equal(falls().length, above);
  isLaid = true;
  const { at: [x, z], level } = CAVE_RIVER.net().lines[0]![60]!;
  assert.ok(falls().length > above && falls() === falls());
  const [nearest] = listenToRivers(waters)(space.worldOf([x, level + 1, z]));
  assert.ok(distanceBetween(nearest!.at, space.worldOf([x, level, z])) < 0.01);
});

test('a boat on a river bank lies tilted on its own bank, though nobody is there to see it', () => {
  const elsewhere: Ground = { under: () => ({ radius: 1000 }) };
  const waiting = createBoating(berths, flowingWorld((position) => highland.withRoots(elsewhere, () => position, space.reaches)), []).boats();
  for (const [index, boat] of waiting.entries()) {
    assert.ok(boat.pitch.at > 0.04 && boat.heave.at > 0.05, `the bow of boat ${index} is in the bank`);
    const bow = along(boat.up, boat.bow, HULL, boat.radius);
    const keel = boat.radius + boat.heave.at + Math.sin(boat.pitch.at) * HULL;
    assert.ok(surfaceRadius(planet, bow) - keel < 0.45, `${(surfaceRadius(planet, bow) - keel).toFixed(2)} m of bank over the keel of boat ${index}`);
  }
});

test('no river begins with an edge: the drawn water comes out of nothing', () => {
  const { corners, triangles } = riverBody(rivers!, WORLD_SEED);
  const { floats } = RIVER_MESH;
  for (const line of rivers!.netOf(WORLD_SEED).lines) {
    const head = scale(directionIn(rivers!.country, line[0]!.at), VOLUNA_OF_THE_WORLD.shape.radius + line[0]!.level);
    const leaves = Array.from({ length: corners.length / floats }, (_, corner) => corners.subarray(corner * floats, (corner + 1) * floats)).filter((corner) => distanceBetween([corner[0]!, corner[1]!, corner[2]!], head) < line[0]!.half * 1.05).map((corner) => corner[12]!);
    assert.ok(leaves.length > 0 && Math.min(...leaves) > 0.8 && triangles.length > 0);
  }
});

test('whoever wades into a river of the other planet gets wet, and rings run from the legs', () => {
  const shape = shapeCave(planCave());
  const caves = createCaverns(caveSpace({ foot: scale(RIFT_OF_THE_WORLD.up, -1000), inward: RIFT_OF_THE_WORLD.inward }, shape.bounds), shape, planGallery());
  const { up, bow, radius } = berths[0]!;
  const start = add(scale(up, radius!), add(scale(bow, -3.6), scale(cross(bow, up), -2)));
  const way = cross(bow, up);
  const simulation = createSimulation({ under: () => ({ radius: 1000 }), sea: 999 }, scale(RIFT_OF_THE_WORLD.up, 1000), undefined, undefined, undefined, undefined, undefined, withHighland(caves, highland));
  space.settle(start);
  simulation.teleport(start, way);
  for (let step = 0; step < 90; step++) simulation.step(steerIntent({ ...STILL, ahead: 1 }, way, simulation.walker()), 1 / 30);
  space.stay(false);
  assert.ok(simulation.limbsInWater().some(({ under }) => under > 0), 'the legs are dry');
  assert.ok(simulation.ripples.at(simulation.seconds()).length >= 3, 'no rings');
});

test('a boat pushed off its bank runs down its river, on the water of that river', () => {
  const elsewhere: Ground = { under: () => ({ radius: 1000 }) };
  const boating = createBoating(berths, flowingWorld((position) => highland.withRoots(elsewhere, () => position, space.reaches)), []);
  const { up, bow, radius } = berths[0]!;
  for (let step = 0; step < 900; step++) {
    if (step < 120) boating.nudge({ position: scale(along(up, bow, 2.9 - step * 0.03, radius!), radius!), forward: scale(bow, -1), speed: 1.2 });
    boating.drift(step / 30, 1 / 30);
  }
  const boat = boating.boats()[0]!;
  assert.ok(distanceBetween(boat.up, up) * radius! > 8, `it went ${(distanceBetween(boat.up, up) * radius!).toFixed(1)} m`);
  assert.ok(Math.abs(boat.radius - openWaterOf(planet)(boat.up)!.radius) < 0.05, 'it is not on the river');
});

test('a place of the caves that shall have a boat has one near, with a dry bow and water under the stern', () => {
  const found = riverBerths();
  assert.equal(found.length, BOATS_BY.length);
  for (const [index, { at: [x, z], ahead: [ahead, aside], level }] of found.entries()) {
    assert.ok(Math.hypot(x - BOATS_BY[index]![0], z - BOATS_BY[index]![1]) < 25);
    assert.ok(farFloor(x + ahead * HULL, z + aside * HULL) > level && farFloor(x - ahead * HULL, z - aside * HULL) < level - 0.2);
  }
});
