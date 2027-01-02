/** @central Rock, soil and moss under the earth: painted by layered noise and never by the clouds' cells, drawn fine and without cracks near the eye, strewn with rocks and plants off the trails, and shaded by the rock before the lights. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runsDrawn, skinPatches } from '../src/engine/gpu/fine-skin.ts';
import { caveRockWgsl } from '../src/engine/gpu/shaders/cave-rock.wgsl.ts';
import { CAVE_WALL_WGSL } from '../src/engine/gpu/shaders/cave-wall.wgsl.ts';
import { FINE_SKIN, FINE_SKIN_WGSL } from '../src/engine/gpu/shaders/fine-skin.wgsl.ts';
import { rootsAirWgsl, rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { distanceBetween, dot, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { CAVE_BOULDERS } from '../src/engine/mesh/roots/cave-boulders.ts';
import { withCavePlants } from '../src/engine/mesh/roots/cave-plants.ts';
import { caveBoulders, strewCavesPatiently } from '../src/engine/mesh/roots/cave-strewn.ts';
import { lightSeen } from '../src/engine/mesh/roots/cave-sight.ts';
import { withStones } from '../src/engine/mesh/roots/with-stones.ts';
import { brokenRock } from '../src/engine/mesh/strewn/broken-rocks.ts';
import { looseEdges, type RootSolid } from '../src/engine/mesh/roots/root-mesh.ts';
import { lawnSods } from '../src/engine/mesh/roots/root-lawn.ts';
import { SKIN_YIELDS, skinYields } from '../src/engine/mesh/roots/skin-yields.ts';
import { dressedPatiently, ROOT_VERTEX_BYTES, STREWN_YIELDS } from '../src/engine/mesh/roots/root-load.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { HOTEL_SITES } from '../src/engine/world/hotel/index.ts';
import { farFloor, toFarTrail } from '../src/engine/world/roots/far-cave.ts';
import { FAR_TEMPLE } from '../src/engine/world/roots/far-temple.ts';
import { collisionsIn } from '../src/engine/world/placement-rules.ts';
import { RIFT_FLOOR } from '../src/engine/world/roots/rift-floor.ts';
import { layRootGround } from '../src/engine/world/roots/root-ground.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';
import { diceOf } from '../src/engine/world/dice.ts';
import { LARGE } from './support/large-planet.ts';

const plan = planRoots();
const readsCells = /\bgrainAt\(|textureSample\w*\(grain\b/;

test('no wall or floor under the earth is painted with the cells of the clouds, which look like lace', () => {
  assert.doesNotMatch(CAVE_WALL_WGSL, readsCells);
  assert.doesNotMatch(caveRockWgsl({ recipe: LARGE, seed: 7 }), readsCells);
  assert.doesNotMatch(FINE_SKIN_WGSL, readsCells);
  const stone = rootsStoneWgsl({ recipe: LARGE, seed: 7 });
  const painting = ['turfAt', 'stoneRootGrown', 'rootGrown', 'greenInWest', 'carvedShare', 'carvedWall', 'dampOf', 'stoneFragment'];
  for (const name of painting) {
    const from = stone.indexOf(`fn ${name}(`);
    assert.ok(from >= 0, `${name} is gone`);
    assert.doesNotMatch(stone.slice(from, stone.indexOf('\n}\n', from)), readsCells, name);
  }
});

test('a step is never narrower than what it is drawn with', () => {
  const step = CAVE_WALL_WGSL.slice(CAVE_WALL_WGSL.indexOf('fn stepped('));
  assert.match(step.slice(0, step.indexOf('\n}\n')), /let soft = [^;]*pixel \* pixel/);
});

test('the mist under the earth is scattered by a hash, for a smooth formula of the direction draws rings', () => {
  const air = rootsAirWgsl({ recipe: LARGE, seed: 7 }, { isClosing: false });
  const from = air.indexOf('fn mistJitter(');
  assert.ok(from >= 0);
  assert.match(air.slice(from, air.indexOf('\n}\n', from)), /hash3\(bitcast<vec3i>\(direction\)/);
});

const PATCHES = skinPatches(FINE_SKIN);
const stepAt = (index: number): readonly number[] => [...PATCHES.steps.subarray(index * 4, index * 4 + 3)];

test('a patch covers its triangle once, corner to corner', () => {
  for (const { pieces, first, count } of PATCHES.levels) {
    assert.equal(count / 3, pieces ** 2);
    let covered = 0;
    for (let at = first; at < first + count; at += 3) {
      const [a, b, c] = [0, 1, 2].map((corner) => stepAt(PATCHES.triangles[at + corner]!)) as [number[], number[], number[]];
      for (const step of [a, b, c]) assert.equal(step[0]! + step[1]! + step[2]!, pieces);
      covered += (b[1]! - a[1]!) * (c[2]! - a[2]!) - (b[2]! - a[2]!) * (c[1]! - a[1]!);
    }
    assert.equal(Math.abs(covered), pieces ** 2);
  }
});

test('each patch can slide onto the next coarser one before it is swapped, and the relief is gone before patches are too coarse to hold it', () => {
  FINE_SKIN.levels.slice(1).forEach(({ pieces, settles }, index) => {
    const finer = FINE_SKIN.levels[index]!;
    assert.equal(finer.pieces, 2 * pieces);
    assert.ok(finer.settles[1] < settles[0]);
  });
  assert.ok(FINE_SKIN.relief[1] <= FINE_SKIN.levels[1].settles[1]);
  assert.deepEqual(PATCHES.levels.map(({ within }) => within), FINE_SKIN.levels.map(({ settles }) => settles[1]));
});

test('every run of the skin is drawn once, near ones finely and the rest in as few goes as can be', () => {
  const runs = [0, 10, 28, 55, 200, 300].map((x, index) => ({ centre: [x, 0, 0] as const, radius: 4, first: index * 30, count: 30, isLevel: false }));
  const { fine, plain } = runsDrawn(PATCHES.levels, runs, [0, 0, 0], () => true);
  assert.deepEqual(fine.map(({ level, run }) => [level.pieces, run.first]), [[8, 0], [8, 30], [4, 60], [2, 90]]);
  assert.deepEqual(plain, [{ first: 120, count: 60 }]);
  const level = runsDrawn(PATCHES.levels, runs.map((run) => ({ ...run, isLevel: true })), [0, 0, 0], () => true);
  assert.deepEqual(level, { fine: [], plain: [{ first: 0, count: 180 }] });
});

const flatFloor = (left: number, near: number, cells: number, high: (x: number, z: number) => number): RootSolid => {
  const side = cells + 1;
  const corners = Float32Array.from({ length: side * side * 3 }, (_, index) => {
    const [x, z] = [left + (Math.floor(index / 3) % side) * 2, near + Math.floor(index / 3 / side) * 2];
    return [x, high(x, z), z][index % 3]!;
  });
  const triangles = Uint32Array.from({ length: cells * cells }, (_, cell) => (cell % cells) + Math.floor(cell / cells) * side).reduce<number[]>((all, at) => [...all, at, at + side, at + 1, at + 1, at + side, at + side + 1], []);
  return { corners, normals: Float32Array.from({ length: corners.length }, (_, index) => (index % 3 === 1 ? 1 : 0)), triangles: Uint32Array.from(triangles) };
};
const turnedOver = ({ corners, normals, triangles }: RootSolid): RootSolid => ({ corners, normals: normals.map((share) => -share), triangles: triangles.toReversed() });
const HALL = flatFloor(-60, -185, 36, farFloor);

test('a fallen rock is whole, round as a broken stone and sunk in the ground', () => {
  const dice = diceOf(5, 5);
  for (const size of [0.3, 1.4]) {
    const { corners, normals, triangles } = brokenRock(CAVE_BOULDERS, [0, 0, 0], size, dice);
    assert.equal(looseEdges(triangles, corners.length).length, 0);
    const middle = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis]!, 0) / corners.length) as unknown as Vec3;
    assert.ok(corners.every((corner, index) => dot(sub(corner, middle), normals[index]!) > 0), 'a side looks inward');
    assert.ok(Math.min(...corners.map(([, y]) => y)) < 0 && Math.max(...corners.map(([, y]) => y)) > size * 0.3);
  }
});

test('a rock sunk in the lowest floor is stood on, and the storeys above it stay where they are', () => {
  const floor = { ...flatFloor(-8, -8, 8, () => 0), parts: [{ first: 0, rank: 1, within: [{ min: [-99, -99, -99], max: [99, 99, 99] }] }] } as const;
  const { corners, normals, triangles } = brokenRock(CAVE_BOULDERS, [0.3, 0, 0.2], 1.2, diceOf(5, 5));
  const storeyed = withStones(floor, [flatFloor(-4, -4, 4, () => 11), turnedOver(flatFloor(-4, -4, 4, () => 10))]);
  const skin = withStones(storeyed, [{ corners: Float32Array.from(corners.flat()), normals: Float32Array.from(normals.flat()), triangles: Uint32Array.from(triangles) }]);
  const ground = layRootGround(skin);
  assert.ok(ground.topUnder(0.3, 0.2, 2, 3)! > 0.3);
  for (const [x, z] of [[0.3, 0.2], [-3, -3]] as const) assert.ok(Math.abs(ground.topUnder(x, z, 11, 1)! - 11) < 0.01);
});

test('rocks and ferns lie on the floor of the hall, never on its trails and never in each other', () => {
  const strewn = hurried(strewCavesPatiently(plan, HALL));
  assert.deepEqual(collisionsIn(RIFT_FLOOR, strewn), []);
  const rocks = caveBoulders(strewn);
  assert.ok(rocks.corners.length > 0);
  for (let at = 0; at < rocks.corners.length; at += 3) {
    const [x, y, z] = [rocks.corners[at]!, rocks.corners[at + 1]!, rocks.corners[at + 2]!];
    assert.ok(toFarTrail(x, z) > 1, `a rock lies on the trail at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.ok(Math.abs(y - farFloor(x, z)) < CAVE_BOULDERS.sizes[1] * 3);
  }
  const { rows, runs } = withCavePlants({ rows: new Float32Array(0), runs: [], trunks: new Float32Array(0), lays: new Float32Array(0) }, strewn);
  assert.ok(runs.length > 0 && rows.length > 0);
  assert.equal(runs.reduce((sum, { count }) => sum + count, 0), strewn.filter(({ kind }) => kind !== 'fallen rock').length);
});

test('no grass grows on the rocks that were strewn over the skin', () => {
  const lawn = { ...flatFloor(0, 0, 8, () => 0), levelAt: () => 1, clue: [0, 1e4, 0] as const, openAt: () => 1, pass: [0, 1e4, 0] as const };
  const grownOn = (grassUntil: number): number => lawnSods({ ...lawn, grassUntil }, { first: 0, count: lawn.triangles.length }).length;
  assert.ok(grownOn(Infinity) > 100);
  assert.equal(grownOn(0), 0);
});

test('the skin keeps its measure where people made or wrote something, and gives way on bare rock', () => {
  const at: Vec3 = [-28, farFloor(-28, -110), -110];
  const yieldsWith = (windows: readonly number[]): ((spot: Vec3) => number) => skinYields(plan, Float32Array.from(windows));
  assert.equal(yieldsWith([])(at), 1);
  assert.equal(yieldsWith([...at, 0, 1, 0, 1, 0, 0, 0, 0, 0])(at), 0);
  assert.equal(yieldsWith([])(plan.pass), 0);
  assert.equal(yieldsWith([])([FAR_TEMPLE.at[0], FAR_TEMPLE.floor, FAR_TEMPLE.at[1]]), 0);
  for (const { sill } of Object.values(HOTEL_SITES)) assert.equal(yieldsWith([])(sill), 0);
  assert.ok(SKIN_YIELDS.door[0] > 4);
});

test('a rock before a light throws a shadow that softens with distance', () => {
  const light = { at: [0, 60, 0] as const, wide: 9, shines: 1 };
  const ballAt = (height: number) => (x: number, y: number, z: number): number => 5 - distanceBetween([x, y, z], [0, height, 0]);
  const seenFrom = (height: number, aside: number): number => lightSeen(ballAt(height), [aside, 0, 0], light, 10);
  assert.equal(seenFrom(12, 0), 0);
  assert.ok(seenFrom(12, 30) > 0.95);
  const softness = (height: number): number => Array.from({ length: 80 }, (_, step) => seenFrom(height, step * 0.25)).filter((seen) => seen > 0.05 && seen < 0.95).length;
  assert.ok(softness(24) > softness(8), `${softness(24)} soft steps far, ${softness(8)} near`);
});

test('the card can tell a strewn rock from the ground, so it paints no grass on one', () => {
  const corners = new Float32Array([0, -60, 90, 1, -60, 90, 0, -60, 91]);
  const normals = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const dress = (yields: number, groundUntil: number): readonly number[] => {
    const shares = new Uint8Array(hurried(dressedPatiently(shapeRoots(plan), { corners, normals }, { sightOf: () => ({ tree: 0, sky: 0 }), yieldsAt: () => yields, wrought: [groundUntil, groundUntil] })));
    return [0, 1, 2].map((corner) => shares[corner * ROOT_VERTEX_BYTES + 18]!);
  };
  assert.deepEqual(dress(1, 0), [STREWN_YIELDS, STREWN_YIELDS, STREWN_YIELDS]);
  for (let byte = 0; byte <= 255; byte++) assert.ok(!dress(byte / 255, 3).includes(STREWN_YIELDS));
});
