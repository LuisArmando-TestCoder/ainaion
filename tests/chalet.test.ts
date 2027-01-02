/** @central The chalet, held to what it promises whatever its size and wherever it stands: nothing in it runs into anything else, every way in stays open, its stones reach the ground, the body walks in and is stopped by the walls, and it stays within what a frame can carry. On Voluna there is one, at the water, with a walk to its steps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { castingMesh, CHALET_LEVELS, CHALET_MESH, piecesMesh } from '../src/engine/mesh/chalet/chalet-mesh.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { groundOfFrames } from '../src/engine/world/bridges/index.ts';
import { builtChalet, CHALET, type Chalet, CHALET_LIGHT, chaletShell, type ChaletWish, framedChalet, lampsOf, lightBoxes, localIn, meet, type Piece, reachOfBody, type Solid, waysIn } from '../src/engine/world/chalet/index.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const RADIUS = 2400;
const UP: Vec3 = normalize([0.3, 0.8, 0.4]);
const AHEAD: Vec3 = normalize([0.8, -0.3, 0]);
const ASKED_FOR = ['armchair', 'balustrade', 'bed', 'chandelier', 'coffee table', 'curtain', 'deck chair', 'floor lamp', 'footstool', 'glazed gable', 'hearth', 'jetty', 'kitchen', 'lantern', 'mantel things', 'mirror', 'picture', 'rug', 'side table', 'sofa', 'stairs'];
const MOST = [{ whole: 38000, detail: 82000, small: 36000, fine: 34000, things: 8000 }, { whole: 3600, detail: 24000, small: 13000, fine: 12000, things: 3200 }, { whole: 2700, detail: 5600, small: 9000, fine: 9500, things: 2400 }] as const;
const MOST_CASTING = 12000;
const HEADROOM = 1.75;

const WISHES: Readonly<Record<string, ChaletWish>> = {
  'as it stands': CHALET,
  small: { ...CHALET, long: 9.5, half: 4 },
  large: { ...CHALET, long: 15, half: 5.6 },
  'long and narrow': { ...CHALET, long: 14, half: 4.2 },
  'with a flatter roof': { ...CHALET, steep: 1.45, half: 5 },
  'with a short jetty and a deep deck': { ...CHALET, deck: { deep: 6, past: 1, steps: 3.4 }, jetty: { long: 7, wide: 2.4, off: 2 } },
};
const LANDS: Readonly<Record<string, (up: Vec3) => number>> = {
  level: () => 0,
  uneven: ([x, , z]) => 0.5 * Math.sin(x * RADIUS * 0.31) + 0.4 * Math.cos(z * RADIUS * 0.23),
};

const standing = (wish: ChaletWish, heightAt: (up: Vec3) => number): Chalet => builtChalet({ up: UP, ahead: AHEAD }, { radius: RADIUS, heightAt }, wish);
const named = (chalet: Chalet): readonly string[] => chalet.pieces.map(({ name }) => name);
const placeOf = ({ foot, up, ahead, aside }: Chalet, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

test('everything of the pictures the chalet was asked for by is in it', () => {
  const names = named(standing(CHALET, LANDS.level!));
  assert.deepEqual(ASKED_FOR.filter((name) => !names.includes(name)), [], names.join(', '));
});

test('whatever is made is drawn: no solid of any piece lays nothing before an eye among its things', () => {
  const { pieces, house } = standing(CHALET, LANDS.level!);
  const trianglesOf = (piece: Piece, solid: Solid): number => Object.values(piecesMesh([{ ...piece, solids: [solid], things: [] }], house)).reduce((sum, { length }) => sum + length, 0);
  const unseen = pieces.flatMap((piece) => piece.solids.filter((solid) => trianglesOf(piece, solid) === 0).map(({ shape, finish }) => `${shape} of ${finish} in ${piece.name}`));
  assert.deepEqual(unseen, []);
});

for (const [size, wish] of Object.entries(WISHES)) for (const [land, heightAt] of Object.entries(LANDS)) {
  const chalet = standing(wish, heightAt);
  test(`a chalet ${size} on ${land} ground: no object runs into another or into a way through`, () => {
    const furnished = chalet.pieces.map((piece) => ({ name: piece.name, reaches: piece.bodies.map(reachOfBody) }));
    const ways = waysIn(chalet.house);
    const shell = new Set(chaletShell(chalet.house).map(({ name }) => name));
    const loose = furnished.filter(({ name }) => !shell.has(name));
    const clashes = loose.flatMap(({ name, reaches }, index) => loose.slice(index + 1).filter((other) => reaches.some((reach) => other.reaches.some((box) => meet(reach, box)))).map((other) => `${name} in ${other.name}`));
    const barred = loose.filter(({ reaches }) => reaches.some((reach) => ways.some((way) => meet(reach, way)))).map(({ name }) => name);
    assert.deepEqual({ clashes, barred }, { clashes: [], barred: [] });
  });

  test(`a chalet ${size} on ${land} ground stands on it: the stones under its walls go into the earth all round`, () => {
    const { room, plinth } = chalet.house.plan;
    const lowest = Math.min(...chalet.pieces.flatMap(({ bodies }) => bodies.map(({ box }) => box.low[1])));
    const deepest = Math.min(...[room.back, 0, room.front].flatMap((x) => [-plinth.half, plinth.half].map((z) => chalet.house.groundAt(x, z))));
    assert.ok(lowest < deepest, `${lowest} is not under ${deepest}`);
  });

  test(`a chalet ${size} on ${land} ground: the feet find its floor and its loft, and its walls are solid`, () => {
    const ground = groundOfFrames([framedChalet(chalet)]);
    const { room, loft, stairs } = chalet.house.plan;
    const floorAt = (x: number, over: number, z: number): number => {
      const at = placeOf(chalet, [x, over, z]);
      return ground.topUnder(normalize(at), length(at), 0.3) - length(placeOf(chalet, [x, 0, z]));
    };
    const door = (chalet.house.plan.glazing.open[0] + chalet.house.plan.glazing.open[1]) / 2;
    assert.ok(Math.abs(floorAt(room.front - 0.6, 0.1, door)) < 0.06);
    const flight = (stairs.sides[0] + stairs.sides[1]) / 2;
    assert.ok(Math.abs(floorAt(loft.front - 1.8, loft.floor + 0.1, flight) - loft.floor) < 0.08);
    assert.ok(ground.holds(placeOf(chalet, [0, 1, room.half + room.wall / 2])));
    assert.ok(!ground.holds(placeOf(chalet, [room.front - 0.6, 1, door])));
    assert.ok(!ground.holds(placeOf(chalet, [room.front - 0.6, HEADROOM, door])));
  });

  test(`a chalet ${size} on ${land} ground: every stair is one step up from the last`, () => {
    const { stairs, loft } = chalet.house.plan;
    const ground = groundOfFrames([framedChalet(chalet)]);
    const flight = (stairs.sides[0] + stairs.sides[1]) / 2;
    const heights = Array.from({ length: stairs.steps - 1 }, (_, step) => {
      const over = ((step + 1) * loft.floor) / stairs.steps;
      const at = placeOf(chalet, [stairs.foot - (step + 0.5) * stairs.going, over + 0.1, flight]);
      return ground.topUnder(normalize(at), length(at), 0.25) - length(chalet.foot) - over;
    });
    assert.ok(heights.every((miss) => Math.abs(miss) < 0.1), heights.map((miss) => miss.toFixed(2)).join(' '));
  });

  test(`a chalet ${size} on ${land} ground is no heavier than a frame can carry`, () => {
    const triangles = (corners: { readonly length: number }): number => corners.length / WORK_VERTEX_FLOATS / 3;
    const share = Math.max(1, (wish.long * wish.half) / (CHALET.long * CHALET.half));
    CHALET_MESH.laidFrom.forEach((metres, nth) => {
      const meshes = piecesMesh(chalet.pieces, chalet.house, metres);
      const made = CHALET_LEVELS.map((level) => [level, triangles(meshes[level])] as const);
      assert.deepEqual(made.filter(([level, count]) => count === 0 || count > MOST[nth]![level] * share), [], `from ${metres} m: ${JSON.stringify(made)}`);
    });
    const casting = triangles(castingMesh(chalet.pieces, chalet.house));
    assert.ok(casting > 0 && casting <= MOST_CASTING * share, `${casting}`);
  });

  test(`a chalet ${size} on ${land} ground gives its light no more to work out than it has room for`, () => {
    assert.ok(lightBoxes(chalet).length <= CHALET_LIGHT.most);
    assert.ok(lampsOf(chalet).length > 0 && lampsOf(chalet).length <= CHALET_LIGHT.burning);
  });
}

test('Voluna has one chalet, level at the side of a lake, with its deck to the water', () => {
  const { chalet: land, rivers } = VOLUNA_OF_THE_WORLD;
  const chalet = land!.chaletOf(WORLD_SEED)!;
  const { deck, jetty, room } = chalet.house.plan;
  const lakes = rivers!.lakesOf(WORLD_SEED);
  assert.equal(lakes.length, 1);
  const toWater = (x: number, z: number): number => rivers!.riverAt(normalize(placeOf(chalet, [x, 0, z])), WORLD_SEED)?.toBank ?? Infinity;
  const pier = (jetty.sides[0] + jetty.sides[1]) / 2;
  assert.ok([room.back, 0, room.front].every((x) => [-room.half, 0, room.half].every((z) => toWater(x, z) > 0)), 'the house stands in the water');
  assert.ok(toWater(deck.front + jetty.long, pier) < -1, 'the jetty ends on land');
  assert.ok(length(chalet.foot) - VOLUNA_OF_THE_WORLD.shape.radius > lakes[0]!.level + 0.5, 'the floor lies too low over the lake');
});

test('the lake lies clear of the paths that were there before it, so no loop and no bridge gives way to it', () => {
  const { rivers, trails } = VOLUNA_OF_THE_WORLD;
  const ways = hurried(trails!.waysPatiently(WORLD_SEED));
  assert.ok(ways.length > 1000);
  rivers!.lakesOf(WORLD_SEED).forEach(({ line }) => line.forEach(({ at: [x, z], half }) => assert.ok(ways.every(([wx, wz]) => Math.hypot(wx - x, wz - z) > half + 10))));
});

test('one walk leads to the steps of the chalet on Voluna, dry and round the house, and the yard belongs to it', () => {
  const { chalet: land, rivers, trails, shape: { radius } } = VOLUNA_OF_THE_WORLD;
  const chalet = land!.chaletOf(WORLD_SEED)!;
  const { room, deck } = chalet.house.plan;
  const walk = trails!.pathsOf(WORLD_SEED).at(-1)!;
  const local = walk.map((up) => localIn(chalet, scale(up, radius)));
  assert.ok(walk.slice(1).every((up, index) => distanceBetween(up, walk[index]!) * radius < 4));
  assert.ok(distanceBetween([local.at(-1)![0], 0, local.at(-1)![2]], [deck.front, 0, 0]) < 2);
  assert.ok(walk.every((up) => (rivers!.riverAt(up, WORLD_SEED)?.toBank ?? Infinity) > 0), 'the walk is wet');
  assert.ok(local.every(([x, , z]) => x < room.back || x > deck.front || Math.abs(z) > deck.half), 'the walk runs into the house');
  assert.ok([room.back, 0, deck.front].every((x) => trails!.metres.measure(normalize(placeOf(chalet, [x, 0, 0])), WORLD_SEED) <= 0));
});
