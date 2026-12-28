/** @central The ground of a planet cut into tiles must lie on the graphics card before anything can be drawn on it, because every shader that asks for a height looks its tile up there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGroundStore } from '../src/engine/gpu/ground-bake.ts';
import { inView } from '../src/engine/gpu/terrain-pass.ts';
import { TILE_HEADER, tileUnder } from '../src/engine/world/ground-tiles.ts';
import { COMPARED } from '../verify/compared-planets.ts';

const NOTHING = (): unknown => new Proxy(() => undefined, { get: () => NOTHING(), apply: () => NOTHING() });
const FACES = [0, 1, 2, 3, 4, 5];

const HIGHEST = 7;
const RADIUS = COMPARED.voluna.shape.radius;

function laidGround(written = new Map<unknown, ArrayLike<number>>()): ReturnType<typeof createGroundStore> {
  Object.assign(globalThis, { GPUBufferUsage: { STORAGE: 128, COPY_SRC: 4, COPY_DST: 8, MAP_READ: 1 }, GPUMapMode: { READ: 1 } });
  const device = {
    createBuffer: ({ label, size }: GPUBufferDescriptor) => ({ label, mapAsync: async () => undefined, getMappedRange: () => new Float32Array(size / 4).fill(HIGHEST).buffer, destroy: () => undefined }),
    createShaderModule: NOTHING,
    createComputePipeline: NOTHING,
    createBindGroup: NOTHING,
    createCommandEncoder: NOTHING,
    queue: { writeBuffer: (buffer: unknown, _: number, data: ArrayLike<number>) => written.set(buffer, data), submit: () => undefined },
  } as unknown as GPUDevice;
  return createGroundStore(device, { recipe: COMPARED.voluna, seed: 7 });
}

test('a tile counts as high as its own ground, so high mountains elsewhere never draw the ground behind the eye', async () => {
  const { terrainCeiling } = COMPARED.voluna.shape;
  const ground = laidGround();
  ground.attend([0, RADIUS + HIGHEST + 2, 0]);
  const beside = { normal: [1, 0, 0], offset: -60 } as const;
  const seen = (): number => ground.pieces().filter((piece) => inView(COMPARED.voluna.shape, piece, [[...beside.normal, beside.offset]])).length;
  assert.ok(ground.pieces().every(({ span }) => span.high === terrainCeiling));
  const guessed = seen();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(ground.pieces().every(({ span }) => span.low === HIGHEST && span.high === HIGHEST));
  assert.ok(seen() < guessed);
});

test('the ground is laid as soon as it is made, before any eye has asked for it', () => {
  const written = new Map<unknown, ArrayLike<number>>();
  const ground = laidGround(written);
  const header = written.get(ground.heights);
  assert.equal(header?.length, TILE_HEADER.floats);
  const laid = new Set(ground.pieces().map(({ index }) => index));
  FACES.forEach((face) => assert.ok(laid.has(tileUnder(header!, { face, across: 0.3, along: 0.7 }))));
});
