/** @central Showing the stones of a wall holds up no picture: drawing only ever asks for a cell, one at a time and the nearest first, two eyes in one picture never undo each other's work, and no cell of the fortress is more than a mason can lay in a moment. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLaidWalls } from '../src/engine/gpu/laid-walls.ts';
import type { LaidCell } from '../src/engine/mesh/laid-cells.ts';
import { hurried } from '../src/engine/math/patience.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { masonryMesh } from '../src/engine/mesh/bridges/index.ts';
import { indexedWallPatiently, LAID_CELLS, laidMesh, type WallFaces } from '../src/engine/mesh/laid-cells.ts';
import { courtMasses } from '../src/engine/mesh/temple-courts.ts';
import { templeStones } from '../src/engine/mesh/temple-stones.ts';
import { buildPlanet, templeOn, WORLD_SEED } from '../src/engine/world/index.ts';
import { greatBridgeIn } from '../src/engine/world/planets/voluna-ways.ts';
import { RIFT_FRAME } from '../src/engine/world/roots/salar.ts';

const MOST = { faces: 160, triangles: 12000 } as const;
const SAMPLED = { busiest: 12, every: 25 } as const;
const PICTURES = 60;
const SEES_ALL = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1e6]);

const cellAt = (along: number): LaidCell => ({ key: `ashlar ${along}`, kind: 'ashlar', place: [along, 0, 0] });

async function laidFor(eyes: readonly Vec3[], cells: readonly LaidCell[]): Promise<readonly string[]> {
  Object.assign(globalThis, { GPUBufferUsage: { VERTEX: 1, COPY_DST: 2 } });
  const asked: string[] = [];
  const device = { createBuffer: () => ({ destroy: () => undefined }), queue: { writeBuffer: () => undefined } } as unknown as GPUDevice;
  const pass = { setVertexBuffer: () => undefined, draw: () => undefined } as unknown as GPURenderPassEncoder;
  const walls = createLaidWalls(device, [{ work: device, worldOf: (local) => local, faces: [], row: 0 }], () => Promise.resolve({
    cells,
    feel: () => Promise.reject(new Error('nobody touches it')),
    lay: (key) => {
      asked.push(key);
      return Promise.resolve({ words: new Uint32Array(30), corners: 3 });
    },
  }));
  for (let picture = 0; picture < PICTURES; picture++) {
    eyes.forEach((camera) => walls.draw(pass, { camera, viewProjection: SEES_ALL }));
    await new Promise((resolve) => setImmediate(resolve));
  }
  return asked;
}

test('two eyes in one picture lay every stone once', async () => {
  const asked = await laidFor([[2, 2, 2], [402, 2, 2]], [0, 1, 100, 101].map(cellAt));
  assert.deepEqual(asked.toSorted(), [0, 1, 100, 101].map((along) => `ashlar ${along}`).toSorted());
});

test('the nearest stones are laid first and far ones never', async () => {
  assert.deepEqual(await laidFor([[2, 2, 2]], [200, 2, 0, 1].map(cellAt)), ['ashlar 0', 'ashlar 1', 'ashlar 2']);
});

function holdsNoBusyCell(faces: readonly WallFaces[]): void {
  const wall = hurried(indexedWallPatiently(faces));
  const busiest = [...wall.cells.values()].toSorted((one, other) => other.plots.length - one.plots.length);
  assert.ok(busiest[0]!.plots.length <= MOST.faces, `${busiest[0]!.plots.length} faces in one cell`);
  const sampled = Object.keys(LAID_CELLS.size).filter((kind) => kind !== 'carved').flatMap((kind) => busiest.filter((cell) => cell.kind === kind).filter((_, at) => at < SAMPLED.busiest || at % SAMPLED.every === 0));
  const most = Math.max(...sampled.map((cell) => laidMesh(wall, cell, 'rough').corners / 3));
  assert.ok(most <= MOST.triangles, `${most} triangles in one cell`);
}

test('no cell of the fortress is more than a moment of work', () => holdsNoBusyCell(Object.values(masonryMesh(greatBridgeIn(RIFT_FRAME), WORLD_SEED)).map((mesh) => ({ mesh }))));

test('no cell of the temple is more than a moment of work', () => holdsNoBusyCell([templeStones(courtMasses(templeOn(buildPlanet(WORLD_SEED))!))]));

test('no stone of the temple is larger than a mason could lay', () => {
  const { stones } = templeStones(courtMasses(templeOn(buildPlanet(WORLD_SEED))!));
  const largest = Math.max(...[...stones!.values()].map(({ along, up }) => Math.max(along[1], up[1])));
  assert.ok(largest < 3, `${largest.toFixed(1)} m`);
});
