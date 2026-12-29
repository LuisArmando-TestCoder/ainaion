/** @central The nets of world/nets hold in any land. Halls that no planet has are strewn by dice with towers, houses, wells and brooks, and in every one of them the same recipes must grow a labyrinth, threads and a path to a door that collide with nothing. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diceOf } from '../src/engine/world/dice.ts';
import { clearBall, clearBox, clearPillar, clearWater, growLabyrinth, growMycelium, isKeptClear, type LabyrinthRecipe, linkThreads, type MyceliumRecipe, OPEN_AIR, type PathRecipe, pathToDoor, type Surroundings, type Thread } from '../src/engine/world/nets/index.ts';
import { apart, type Spot, topOf } from '../src/engine/world/nets/thread.ts';

const LANDS = [1, 2, 3, 4, 5];
const HALL = { x: [600, 840], z: [-120, 120], floor: 40, tall: 110 } as const;
const MIDDLE: Spot = [720, 58, 0];

const labyrinth: LabyrinthRecipe = {
  noise: 7, cell: 52, turned: 0.3, starts: [720, -12, 0],
  within: { x: HALL.x, z: HALL.z, up: HALL.floor + HALL.tall },
  grows: { from: HALL.floor, flat: 0.9, by: 0.001 },
  bends: [{ metres: 90, by: 12 }], bows: 0.15,
  girth: { low: 2, high: 4, over: [40, 150], uneven: 0.2, atKnots: 0.6, knotReach: 0.3 },
  pieces: 8, anchored: { wall: 2, floor: 2, away: 30 },
  clear: { middle: 4, pushes: 12, keeps: 8 },
  links: { within: 45, pieces: 8, turnsBack: 0.8, bends: 0.4, clearOfWays: 6 },
  level: { steepest: 0.5, lawn: 0.3 },
};
const mycelium: MyceliumRecipe = {
  seed: 3, salt: 1, food: 60, inAir: 0.8, land: { x: HALL.x, z: HALL.z, y: [48, 110], inWall: 0, airMetres: 30, overFloor: 4 },
  clear: { aside: 5, head: [1, 8] }, rounded: 2, meets: 4, bends: 0.6, smells: 90, eats: 14, step: 5, rounds: 60, keepsOn: 0.9, steepest: 0.36, startsEvery: 8,
  girth: { tip: 1.6, gathers: 2.6, most: 3 }, fuses: { within: 24, kin: 12 }, lawn: 0.34,
};
const path: PathRecipe = { girth: { atWay: 2.5, atDoor: 2 }, lawn: 0.3, steepest: 0.35, within: 160, swings: [0.3, 0.5, 0.8, 1.2, 1.7], step: 4, keeps: { intoWall: 0, overFloor: 1 }, passes: { aside: 5, head: 6, after: 16 } };

const intoHall = (x: number, y: number, z: number): number => Math.max(HALL.x[0] - x, x - HALL.x[1], HALL.z[0] - z, z - HALL.z[1], y - HALL.floor - HALL.tall);

const ring: Thread = {
  lawn: 0.3,
  points: Array.from({ length: 90 }, (_, step) => {
    const turn = (step / 90) * 1.8 * Math.PI;
    return { at: [MIDDLE[0] + Math.cos(turn) * 62, 58 + step * 0.3, MIDDLE[2] + Math.sin(turn) * 62] as Spot, girth: 3 };
  }),
};

function landOf(seed: number) {
  const dice = diceOf(seed, 5);
  const beyond = (least: number, most: number): Spot => {
    const [turn, reach] = [dice() * 2 * Math.PI, least + (most - least) * dice()];
    return [MIDDLE[0] + Math.cos(turn) * reach, HALL.floor + 10 + 30 * dice(), MIDDLE[2] + Math.sin(turn) * reach];
  };
  const [tower, lamp, brook] = [beyond(88, 110), beyond(85, 105), dice() * 40 - 20];
  const house = beyond(8, 20);
  const surroundings: Surroundings = {
    ground: { intoWall: intoHall, floorUnder: () => HALL.floor },
    keptClear: [
      clearPillar('a tower', [tower[0], tower[2]], 9),
      clearBall('a lamp', lamp, 12),
      clearBox('a house', { min: [house[0] - 7, house[1] - 4, house[2] - 7], max: [house[0] + 7, house[1] + 9, house[2] + 7] }, 2),
      clearWater('a brook', HALL.floor, (x) => Math.abs(x - MIDDLE[0] - brook) - 3, { aside: 4, over: 8 }),
    ],
  };
  const turn = dice() * 2 * Math.PI;
  const toward = [Math.cos(turn), Math.sin(turn)] as const;
  const door = { name: 'the house', sill: [house[0] + toward[0] * 11, house[1], house[2] + toward[1] * 11] as Spot, toward, straight: 8, rises: 0.1 };
  return { surroundings, door };
}

const collisions = (threads: readonly Thread[], surroundings: Surroundings): readonly Spot[] => threads.flatMap(({ points }) => points.slice(1).filter(({ at }) => isKeptClear(surroundings, at)).map(({ at }) => at));

for (const seed of LANDS) test(`in hall ${seed} a labyrinth, threads and a path to a door grow round all that stands there`, () => {
  const { surroundings, door } = landOf(seed);
  const toDoor = pathToDoor(path, door, [ring], { ...surroundings, keptClear: surroundings.keptClear.filter(({ name }) => name !== 'a brook') });
  const ways = [ring, toDoor];
  const threads = growMycelium(mycelium, ways, surroundings);
  const limbs = growLabyrinth(labyrinth, [...ways, ...threads], surroundings);
  const links = linkThreads(labyrinth, threads, limbs, ways, surroundings);
  assert.ok(threads.length > 10 && limbs.length > 40, `${threads.length} threads and ${limbs.length} limbs`);
  assert.deepEqual(collisions([...threads, ...limbs, ...links], surroundings), []);
  assert.ok(apart(toDoor.points.at(-1)!.at, door.sill) < 1.5);
  for (const { points } of limbs) for (const { at, girth } of points) for (const point of ring.points) assert.ok(apart(at, [point.at[0], topOf(point, ring.lawn), point.at[2]]) > girth, `a limb lies on the way at ${at.map(Math.round).join()}`);
});

test('a door that no path can reach is refused with its name, and never gets a bad path', () => {
  const { surroundings, door } = landOf(1);
  const shutIn = clearPillar('a moat', [door.sill[0], door.sill[2]], 30);
  assert.throws(() => pathToDoor(path, door, [ring], { ...surroundings, keptClear: [shutIn] }), /no path leads to the house/);
});

test('in open air without a wall, limbs are held by the floor alone', () => {
  const open: Surroundings = { ground: { intoWall: OPEN_AIR, floorUnder: () => HALL.floor }, keptClear: [] };
  const limbs = growLabyrinth(labyrinth, [ring], open);
  const lowest = Math.min(...limbs.flatMap(({ points }) => points.map(({ at }) => at[1])));
  assert.ok(limbs.length > 20 && lowest < HALL.floor, `${limbs.length} limbs down to ${lowest.toFixed()}`);
});
