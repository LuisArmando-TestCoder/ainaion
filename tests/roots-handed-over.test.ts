/** @central The land of Voluna arrives while somebody plays, so whatever takes long about it is worked out on its own thread and handed over whole, and nothing that draws may grow a plant. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { loadRootsPatiently, rootBuffersOf } from '../src/engine/mesh/index.ts';
import { layRootGround } from '../src/engine/world/index.ts';

const DRAWING = 'src/engine/gpu';
const GROWS = /\bgrow(?:JungleTree|SmallPlant|JunglePatiently)\b/;

test('nothing that draws grows a plant of the jungle', () => {
  const growers = readdirSync(DRAWING, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts') && GROWS.test(readFileSync(`${DRAWING}/${file}`, 'utf8')));
  assert.deepEqual(growers, []);
});

test('the land of Voluna crosses from its thread without copying a large array, and holds the same ground', () => {
  const load = hurried(loadRootsPatiently());
  const before = layRootGround(load.skin);
  const spots = Array.from({ length: 50 }, (_, index): readonly [number, number] => [index * 3 - 75, index * 2 - 50]);
  const storeys = spots.map(([x, z]) => before.storeys(x, z));
  const buffers = rootBuffersOf(load);
  const arrived = structuredClone(load, { transfer: buffers });
  assert.ok(buffers.every(({ byteLength }) => byteLength === 0));
  assert.ok([...load.grown.values()].flat().every(({ bodies }) => Object.values(bodies).every(({ vertices, triangles }) => vertices.byteLength === 0 && triangles.byteLength === 0)));
  assert.ok(storeys.some((found) => found.length > 0));
  const after = layRootGround(arrived.skin, arrived.cells);
  assert.deepEqual(spots.map(([x, z]) => after.storeys(x, z)), storeys);
});
