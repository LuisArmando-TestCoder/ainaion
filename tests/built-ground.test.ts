/** @central What grows by the great bridge keeps off its stones: the jungle and the grass sown on its lips leave the treads, the walls and the towers bare, and the lawn beside them green. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/index.ts';
import { JUNGLE_ROW_FLOATS, sowJunglePatiently } from '../src/engine/mesh/roots/jungle-sown.ts';
import { ROOT_TUFT_FLOATS, ROOT_TUFTS, sowTile } from '../src/engine/mesh/roots/root-tufts.ts';
import { add, dot, scale } from '../src/engine/math/vec3.ts';
import { approachOf } from '../src/engine/world/bridges/index.ts';
import { GREAT_BRIDGE, greatBridgeIn, isBuiltOn } from '../src/engine/world/planets/voluna-ways.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';
import { lipHeightAt, lipSpots } from '../src/engine/world/roots/rift-lip.ts';
import { PLATEAU_BALL, RIFT_FRAME } from '../src/engine/world/roots/salar.ts';

const spots = lipSpots('west').slice(0, 26);
const long = spots[0]!.length;
const corners = Float32Array.from(spots.flat().flatMap(({ across, inward }) => [across, GORGE.rim + lipHeightAt(across, inward), inward]));
const normals = Float32Array.from({ length: corners.length }, (_, index) => (index % 3 === 1 ? 1 : 0));
const triangles = Uint32Array.from(spots.slice(1).flatMap((_, row) => Array.from({ length: long - 1 }, (__, column) => {
  const at = row * long + column;
  return [at, at + 1, at + long, at + 1, at + long + 1, at + long];
}).flat()));

const bridge = greatBridgeIn(RIFT_FRAME);
const treads = approachOf(bridge, -1).map(({ front, half }) => {
  const at = add(bridge.foot, scale(bridge.ahead, front));
  const wide = PLATEAU_BALL / dot(at, RIFT_FRAME.up);
  return { across: dot(at, RIFT_FRAME.across) * wide, inward: dot(at, RIFT_FRAME.inward) * wide, half };
});
const onTreads = (x: number, z: number): boolean => treads.some(({ across, inward, half }) => Math.abs(x - across) < 0.3 && Math.abs(z - inward) < half);

const spotsIn = (rows: Float32Array, floats: number): readonly (readonly [number, number])[] => Array.from({ length: rows.length / floats }, (_, index) => [rows[index * floats]!, rows[index * floats + 2]!]);

test('no plant of the jungle stands on the stones of the bridge', () => {
  const { rows } = hurried(sowJunglePatiently({ corners, normals, triangles }, []));
  const plants = spotsIn(rows, JUNGLE_ROW_FLOATS);
  assert.ok(plants.length > 100, `only ${plants.length} plants`);
  assert.deepEqual(plants.filter(([x, z]) => onTreads(x, z) || isBuiltOn(x, z, 0)), []);
});

test('no grass grows through the treads', () => {
  const levelAt = (): number => 1;
  const sown = spotsIn(sowTile({ corners, triangles, levelAt, rooms: [], clue: [0, 0, 0], grassUntil: Infinity }, { first: 0, count: triangles.length }), ROOT_TUFT_FLOATS);
  assert.ok(sown.length > ROOT_TUFTS.most / 4, `only ${sown.length} tufts`);
  assert.deepEqual(sown.filter(([x, z]) => onTreads(x, z)), []);
});

test('the lawn beside the way and beyond the walls is free', () => {
  const { inward, across: [west] } = GREAT_BRIDGE;
  assert.ok(isBuiltOn(west - 3, inward, 0) && isBuiltOn(west + 6, inward + 9, 0));
  assert.ok(!isBuiltOn(west - 22, inward, 1) && !isBuiltOn(west - 6, inward + 12, 1) && !isBuiltOn(0, 0, 1));
});
