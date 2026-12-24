/** @central Holds the mesh of every rock model at every fineness in one vertex buffer, for whoever draws rocks: the picture and the shade. */
import { ROCK_SURFACE, rockSurface } from '../mesh/rock-surface.ts';
import { ROCK_KINDS, type RockModel } from '../world/rock-shapes.ts';
import { ROCK_FINENESS, ROCK_SEEN, type RockRun } from './rock-lists.ts';

export const ROCK_VERTEX_BUFFER: GPUVertexBufferLayout = {
  arrayStride: ROCK_SURFACE.floats * 4,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32x3' },
  ],
};

export interface RockShelf {
  readonly draw: (pass: GPURenderPassEncoder, runs: readonly RockRun[]) => number;
}

export function createRockShelf(device: GPUDevice, models: readonly RockModel[]): RockShelf {
  const meshes = models.map((model) => (ROCK_KINDS[model.kind].reach >= ROCK_SEEN.giantsFrom ? [rockSurface(model)] : ROCK_FINENESS.map((every) => rockSurface(model, every))));
  const bytes = meshes.flat().reduce((sum, mesh) => sum + mesh.byteLength, 0);
  const vertices = device.createBuffer({ label: 'rocks', size: bytes, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  let offset = 0;
  const ranges = meshes.map((finenesses) => finenesses.map((mesh) => {
    device.queue.writeBuffer(vertices, offset, mesh);
    const range = { first: offset / (ROCK_SURFACE.floats * 4), count: mesh.length / ROCK_SURFACE.floats };
    offset += mesh.byteLength;
    return range;
  }));
  return {
    draw: (pass, runs) => {
      if (runs.length === 0) return 0;
      pass.setVertexBuffer(0, vertices);
      return runs.reduce((triangles, { model, fineness, first, count }) => {
        const range = ranges[model]![fineness]!;
        pass.draw(range.count, count, range.first, first);
        return triangles + (range.count / 3) * count;
      }, 0);
    },
  };
}
