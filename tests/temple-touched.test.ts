/** @central Holds the great temple to what is drawn of it: a hand meets its wood, its rails and its roofs where they are seen, the doors are open and the walls are not, and a step beside a column stays cheap. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { add, cross, hurried, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createFeltWalls, type Raise, raisedPatiently } from '../src/engine/mesh/index.ts';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { altarGiant, GIANT_STATUE, gardenGiant } from '../src/engine/mesh/giant-statue.ts';
import { courtTrim } from '../src/engine/mesh/temple-courts.ts';
import { createTempleFlesh } from '../src/engine/mesh/temple-flesh.ts';
import { hallWork } from '../src/engine/mesh/temple-hall.ts';
import { shellTrim } from '../src/engine/mesh/temple-shell.ts';
import { matterOf, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation, type Ground, withFeltBuildings } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { buildPlanet, cuts, fromShrine, SHRINE, surfaceRadius, templeFloorAt, templeOn, templePlace, templeTopAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { drapeCloth } from '../src/engine/physics/cloth-drape.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { missedOn, placesOn } from './support/drawn-places.ts';

const PLACES = 40;
const NORMAL = 3;
const TICK = 1 / 60;
const MOST_ASKED = 20_000;
const FELT = new Set(['lacquer', 'wood', 'bronze', 'gold', 'coffer', 'cloth', 'weave', 'chime']);
const ON_A_GIANT = 12;

const planet = buildPlanet(WORLD_SEED);
const temple = templeOn(planet)!;
const { shrine } = temple;
const cloths = cuts.map(drapeCloth);
const skin = parseGiant(readFileSync('assets/giant.bin'));
const tally = { triangles: 0 };
let raised: Promise<unknown> = Promise.resolve();
const raise: Raise = (ask) => {
  const given = Promise.resolve(hurried(raisedPatiently(ask)));
  raised = given.then(() => undefined);
  return given;
};
const flesh = createTempleFlesh(temple, createFeltWalls(), { raise, skin, cloths, tally });
flesh.outside(temple.foot, 1);
await raised;

const inHall = (at: Vec3): Vec3 => fromShrine(shrine, at);
const inCourts = ([x, y, z]: Vec3): Vec3 => add(temple.foot, add(scale(temple.ahead, x), add(scale(temple.up, y), scale(cross(temple.ahead, temple.up), z))));
const hallInside = (): Float32Array => {
  const { chores, finished } = hallWork(skin, cloths);
  chores.forEach((chore) => chore());
  return finished();
};
const ofMatter = (mesh: Float32Array, matter: string): Float32Array => Float32Array.from(spots(mesh).filter((from) => matterOf(mesh[from + 2 * WORK_VERTEX_FLOATS - 1]!) === matter).flatMap((from) => [...mesh.subarray(from, from + 3 * WORK_VERTEX_FLOATS)]));
const spots = (mesh: Float32Array): readonly number[] => Array.from({ length: mesh.length / (3 * WORK_VERTEX_FLOATS) }, (_, nth) => nth * 3 * WORK_VERTEX_FLOATS);
const feltOf = (mesh: Float32Array): Float32Array => Float32Array.from(spots(mesh).filter((from) => FELT.has(matterOf(mesh[from + 2 * WORK_VERTEX_FLOATS - 1]!)!)).flatMap((from) => [...mesh.subarray(from, from + 3 * WORK_VERTEX_FLOATS)]));

([['hall', shellTrim(), inHall], ['courts', courtTrim(temple), inCourts]] as const).forEach(([name, mesh, place]) => {
  test(`a hand meets the rails, brackets and lamps of the ${name} where they are drawn`, () => {
    const drawn = { mesh: feltOf(mesh), floats: WORK_VERTEX_FLOATS, normalAt: NORMAL };
    const missed = missedOn(drawn, placesOn(drawn, PLACES, diceOf(WORLD_SEED, 3)), (at, within) => flesh.outside(place(at), within));
    assert.deepEqual(missed.map(({ at }) => at), []);
  });
});

([['altar', altarGiant(skin), inHall], ['garden', gardenGiant(skin, GIANT_STATUE.near), inCourts]] as const).forEach(([name, mesh, place]) => {
  test(`a hand meets the golden giant of the ${name} where it is drawn`, () => {
    const drawn = { mesh, floats: WORK_VERTEX_FLOATS, normalAt: NORMAL };
    const missed = missedOn(drawn, placesOn(drawn, ON_A_GIANT, diceOf(WORLD_SEED, 7)), (at, within) => flesh.outside(place(at), within));
    assert.deepEqual(missed.map(({ at }) => at), []);
  });
});

const inside = hallInside();
for (const [matter, name] of [['weave', 'cloths'], ['chime', 'chimes'], ['coffer', 'painted ceiling']] as const) {
  test(`a hand meets the ${name} of the hall where they are drawn`, () => {
    const drawn = { mesh: ofMatter(inside, matter), floats: WORK_VERTEX_FLOATS, normalAt: NORMAL };
    const missed = missedOn(drawn, placesOn(drawn, PLACES, diceOf(WORLD_SEED, 9)), (at, within) => flesh.outside(inHall(at), within));
    assert.deepEqual(missed.map(({ at }) => at), []);
  });
}

test('the walls of the hall are solid, its doors are open and its middle is free', () => {
  const { hall, door } = SHRINE;
  const throughDoor = Array.from({ length: 13 }, (_, step): Vec3 => [hall.front - 1 + step * 0.2, 1.3, 0.4]);
  throughDoor.forEach((at) => assert.ok(flesh.outside(inHall(at), 1) > 0.2, `the doorway is shut at ${at}`));
  const inWalls: readonly Vec3[] = [[hall.front + 0.3, 1.3, door.side + 1], [-hall.front - 0.3, 2, 3], [1.85, 2, hall.side + 0.3], [hall.front + 0.3, door.tall + 0.5, 0]];
  inWalls.forEach((at) => assert.ok(flesh.outside(inHall(at), 1) < 0, `no wall at ${at}`));
  assert.ok(flesh.outside(inHall([1.9, 1.4, 0]), 1) > 0.3);
});

test('limbs beside a column are told the floor and meet the column, in light steps', () => {
  const { column } = SHRINE;
  const topAt = (direction: Vec3): number => templeTopAt(temple, direction);
  const bare: Ground = { sea: 0, under: (direction) => ({ radius: Math.max(surfaceRadius(planet, direction), topAt(direction)) }), freeAt: flesh.outside, wood: { isPost: () => false, holds: (point) => flesh.outside(point, 1e-4) < 0 } };
  const ground = withFeltBuildings(bare, { isFelt: flesh.isFelt, topAt, floorAt: (direction) => templeFloorAt(temple, direction) });
  const beside = normalize(inHall([column.front, 0, column.side + column.reach + 0.1]));
  assert.ok(ground.wood!.isPost(beside) && ground.beneathTrees!(beside).radius < length(shrine.floor) + 0.1);
  const from = inHall([column.front - 2.5, 0, column.side + 0.85]);
  const simulation = createSimulation(ground, from, shrine.front, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createTouching([createFending(), createBracing(), createBrushing()]));
  const asked = Array.from({ length: 180 }, () => {
    const before = tally.triangles;
    simulation.step({ forward: 1, turn: 0 }, TICK);
    return tally.triangles - before;
  });
  assert.ok(Math.max(...asked) > 0, 'nobody touched the column');
  assert.ok(Math.max(...asked) < MOST_ASKED, `one step looks at ${Math.max(...asked)} triangles`);
  assert.ok(length(add(simulation.walker().position, scale(from, -1))) > 2, 'the way beside the column is shut');
});

test('whoever stands on the court has the same floor as before', () => {
  const at = normalize(templePlace(temple, [-20, 0, 1]));
  assert.ok(templeFloorAt(temple, at) <= templeTopAt(temple, at));
});
