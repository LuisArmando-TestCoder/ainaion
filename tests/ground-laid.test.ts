/** @central The ground of a planet cut into tiles must lie on the graphics card before anything can be drawn on it, because every shader that asks for a height looks its tile up there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGroundStore } from '../src/engine/gpu/ground-bake.ts';
import { TILE_HEADER, tileUnder } from '../src/engine/world/ground-tiles.ts';
import { COMPARED } from '../verify/compared-planets.ts';

const NOTHING = (): unknown => new Proxy(() => undefined, { get: () => NOTHING(), apply: () => NOTHING() });
const FACES = [0, 1, 2, 3, 4, 5];

test('the ground is laid as soon as it is made, before any eye has asked for it', () => {
  Object.assign(globalThis, { GPUBufferUsage: { STORAGE: 128, COPY_SRC: 4, COPY_DST: 8 } });
  const written = new Map<unknown, ArrayLike<number>>();
  const device = {
    createBuffer: ({ label }: GPUBufferDescriptor) => ({ label }),
    createShaderModule: NOTHING,
    createComputePipeline: NOTHING,
    createBindGroup: NOTHING,
    createCommandEncoder: NOTHING,
    queue: { writeBuffer: (buffer: unknown, _: number, data: ArrayLike<number>) => written.set(buffer, data), submit: () => undefined },
  } as unknown as GPUDevice;
  const ground = createGroundStore(device, { recipe: COMPARED.voluna, seed: 7 });
  const header = written.get(ground.heights);
  assert.equal(header?.length, TILE_HEADER.floats);
  const laid = new Set(ground.pieces().map(({ index }) => index));
  FACES.forEach((face) => assert.ok(laid.has(tileUnder(header!, { face, across: 0.3, along: 0.7 }))));
});
