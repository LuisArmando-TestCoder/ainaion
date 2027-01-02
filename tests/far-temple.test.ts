/** @central The small temple of the far caves is built, not grown: grass keeps to its floor and never climbs on the table, the steps, the feet of the columns or the roofs. Its stones face outwards, close without gaps where the ceiling meets itself, and cost no more triangles than they may. */
import assert from 'node:assert/strict';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { STONE_FORMS } from '../src/engine/mappings/geometry/index.ts';
import { closer, lathe, worn } from '../src/engine/mesh/roots/carved-stone.ts';
import { test } from 'node:test';
import { buildingProblems } from '../src/engine/mesh/roots/buildings.ts';
import { farTemple } from '../src/engine/mesh/roots/far-temple-stones.ts';
import { withStones } from '../src/engine/mesh/roots/with-stones.ts';
import { lawnSods } from '../src/engine/mesh/roots/root-lawn.ts';
import { FAR_TEMPLE, inTemple, isBareInTemple, TEMPLE_COLUMNS, templePosts } from '../src/engine/world/roots/far-temple.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';
import { layRootGround } from '../src/engine/world/roots/root-ground.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { layTrunks } from '../src/engine/world/roots/trunks.ts';

const MOST_TRIANGLES = { closeBy: 82_000, afar: 55_000 } as const;
const temple = farTemple();
const { corners, normals, triangles } = withStones(temple.masonry, [temple.fittings]);
const { footings } = temple;
const cornerOf = (values: Float32Array, corner: number): [number, number, number] => [values[corner * 3]!, values[corner * 3 + 1]!, values[corner * 3 + 2]!];
const minus = (a: readonly number[], b: readonly number[]): number[] => a.map((metres, axis) => metres - b[axis]!);
const dot = (a: readonly number[], b: readonly number[]): number => a.reduce((sum, metres, axis) => sum + metres * b[axis]!, 0);
const cross = ([ax, ay, az]: number[], [bx, by, bz]: number[]): number[] => [ay! * bz! - az! * by!, az! * bx! - ax! * bz!, ax! * by! - ay! * bx!];

test('grass grows on the floor of the temple and on nothing that was carved', () => {
  const lawn = { corners: footings.corners, triangles: footings.triangles, levelAt: (corner: number) => footings.normals[corner * 3 + 1]!, openAt: () => 1, pass: [0, 1e4, 0], clue: [0, 0, 0], grassUntil: Infinity } as const;
  const places = lawnSods(lawn, { first: 0, count: footings.triangles.length }).map(({ at }) => inTemple(at));
  assert.ok(places.length > 200, `only ${places.length} sods on the floor`);
  for (const [x, y, z] of places) {
    assert.ok(Math.abs(y) < 0.05, `a sod lies ${y} m over the floor`);
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) > FAR_TEMPLE.altar.half, 'a sod lies in the table');
    for (const [east, north] of TEMPLE_COLUMNS) assert.ok(Math.hypot(x - east, z - north) > FAR_TEMPLE.columns.foot, 'a sod lies in a column');
  }
});

test('the temple keeps no grass from the meadow far above it', () => {
  assert.ok(!isBareInTemple([FAR_TEMPLE.at[0], GORGE.rim, FAR_TEMPLE.at[1]]));
});

test('every stone faces the way its corners turn', () => {
  let turned = 0;
  for (let at = 0; at < triangles.length; at += 3) {
    const [a, b, c] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    const face = cross(minus(cornerOf(corners, b), cornerOf(corners, a)), minus(cornerOf(corners, c), cornerOf(corners, a)));
    for (const corner of [a, b, c]) {
      const normal = cornerOf(normals, corner);
      assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-3, 'a normal is not one long');
      if (dot(face, normal) < 0) turned++;
    }
  }
  assert.equal(turned, 0);
});

test('looking up from the floor one sees the ceiling and never the back of a stone', () => {
  const eye = [0.4, 1.7, -2.2];
  const spots = Array.from({ length: corners.length / 3 }, (_, corner) => inTemple(cornerOf(corners, corner)));
  for (let ray = 0; ray < 60; ray++) {
    const turn = ray * 2.399963;
    const reach = 2.7 * Math.sqrt((ray + 0.5) / 60);
    const way = minus([Math.cos(turn) * reach, 4.3, Math.sin(turn) * reach], eye);
    let [nearest, facing] = [Infinity, 0];
    for (let at = 0; at < triangles.length; at += 3) {
      const [a, b, c] = [spots[triangles[at]!]!, spots[triangles[at + 1]!]!, spots[triangles[at + 2]!]!];
      const [ab, ac, to] = [minus(b, a), minus(c, a), minus(eye, a)];
      const face = cross(ab, ac);
      const leans = -dot(way, face);
      if (Math.abs(leans) < 1e-12) continue;
      const aside = cross(to, way);
      const [u, v, far] = [dot(ac, aside) / leans, -dot(ab, aside) / leans, dot(to, face) / leans];
      if (u >= 0 && v >= 0 && u + v <= 1 && far > 1e-6 && far < nearest) [nearest, facing] = [far, leans];
    }
    assert.ok(nearest < Infinity && facing > 0, `ray ${ray} slips through the ceiling`);
  }
});

test('the temple stays within its share of triangles', () => {
  const drawn = { closeBy: triangles.length / 3, afar: (temple.afar!.triangles.length + temple.fittings.triangles.length) / 3 };
  assert.ok(drawn.closeBy < MOST_TRIANGLES.closeBy, `${drawn.closeBy} triangles close by`);
  assert.ok(drawn.afar < MOST_TRIANGLES.afar, `${drawn.afar} triangles from afar`);
});

test('no one walks through the table or a column, and one can walk all round the table', () => {
  const posts = layTrunks(Float32Array.from(templePosts().flat()));
  const isSolid = (x: number, z: number): boolean => {
    const { at: [middleX, middleZ], floor, looks: [ahead, aside] } = FAR_TEMPLE;
    return posts.holds([middleX + x * aside + z * ahead, floor, middleZ - x * ahead + z * aside]);
  };
  for (const [x, z] of [...TEMPLE_COLUMNS, [0, 0], [0.8, 0], [0, -0.8], [0.75, 0.75]] as const) assert.ok(isSolid(x, z), `one walks through ${x}, ${z}`);
  for (let step = 0; step < 48; step++) {
    const turn = (step / 48) * 2 * Math.PI;
    assert.ok(!isSolid(Math.cos(turn) * 1.7, Math.sin(turn) * 1.7), 'the way round the table is shut');
  }
});

test('the temple is a sound building: closed plain footings, and clear of the rock around it', () => {
  assert.deepEqual(buildingProblems(temple, shapeRoots().stone), []);
});

test('one stands on the floor, the steps and the table that are drawn', () => {
  const ground = layRootGround(footings);
  const { at: [middleX, middleZ], floor, looks: [ahead, aside], steps, altar } = FAR_TEMPLE;
  const standsAt = (x: number, z: number): number => (ground.topUnder(middleX + x * aside + z * ahead, middleZ - x * ahead + z * aside, floor, 1.2) ?? -Infinity) - floor;
  const drawn = [[2, 0, 0], [0.3, 3.7, 0], [-2.2, -2.1, 0], [0, 0.3, altar.tall], ...steps.slice(1).map(({ half, top }) => [half - 0.25, 0.4, top] as const)] as const;
  for (const [x, z, height] of drawn) assert.ok(Math.abs(standsAt(x, z) - height) < 0.04, `at ${x}, ${z} one stands ${standsAt(x, z)} m over the floor`);
});

test('a building that would slow the picture, let one sink or stand in rock is refused', () => {
  const { masonry } = temple;
  const problems = buildingProblems({ ...temple, footings: masonry }, () => 1);
  for (const fault of ['split near the eye', 'makes a step ask', 'open edges', 'stands in the rock']) assert.ok(problems.some((problem) => problem.includes(fault)), `nobody notices: ${fault}`);
});

test('time only takes stone away from the temple, never deeper than its form says', () => {
  const plain = lathe(closer([[0.23, 0], [0.23, 2]], 0.1), 24);
  const weathered = worn(plain, STONE_FORMS.column, { apart: 0.1, own: 3 });
  const girthOf = ([x, , z]: Vec3): number => Math.hypot(x, z);
  const gone = weathered.flat().map((at, corner) => girthOf(plain.flat()[corner]!) - girthOf(at));
  const deepest = STONE_FORMS.column.sunk + STONE_FORMS.column.layers.reduce((sum, { stands }) => sum + stands, 0);
  assert.ok(Math.min(...gone) > -1e-6);
  assert.ok(Math.max(...gone) < deepest);
  assert.ok(Math.max(...gone) > 0.01);
});
