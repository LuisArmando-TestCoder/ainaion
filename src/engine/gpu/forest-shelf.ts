/** @central Holds the mesh of every tree model in every band. No tree is drawn until every mesh is laid, because a tree that borrows the mesh of a farther band shows leaves many times too large up close. */
import { mappedPatiently, type Patient } from '../math/patience.ts';
import { growTree, treeMesh, type GrownTree } from '../mesh/forest/tree-model.ts';
import { TREE_VERTEX } from '../mesh/forest/tree-brush.ts';
import { BAND_NAMES, FOREST, TREE_KINDS, type Band } from '../world/forest.ts';
import { MODEL_COUNT, type TreeRun } from './forest-lists.ts';

export const TREE_VERTEX_BUFFER: GPUVertexBufferLayout = {
  arrayStride: TREE_VERTEX.bytes,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: TREE_VERTEX.offset, format: 'snorm16x4' },
    { shaderLocation: 2, offset: TREE_VERTEX.normal, format: 'snorm8x4' },
    { shaderLocation: 3, offset: TREE_VERTEX.paint, format: 'unorm8x4' },
    { shaderLocation: 4, offset: TREE_VERTEX.traits, format: 'uint8x4' },
  ],
};

interface Laid {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
}

export interface ForestShelf {
  readonly fill: () => Patient<void>;
  readonly isFull: () => boolean;
  readonly draw: (pass: GPURenderPassEncoder, runs: readonly TreeRun[]) => number;
}

export function createForestShelf(device: GPUDevice, seed: number): ForestShelf {
  const filled = (label: string, data: ArrayBufferLike, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data as ArrayBuffer);
    return buffer;
  };
  const lay = (band: Band, model: GrownTree): Laid => {
    const { vertices, indices } = treeMesh(model, band);
    return { vertices: filled('tree vertices', vertices, GPUBufferUsage.VERTEX), indices: filled('tree indices', indices.buffer, GPUBufferUsage.INDEX), count: indices.length };
  };
  const laid = new Map<Band, readonly Laid[]>();
  return {
    fill: function* () {
      const models = yield* mappedPatiently(Array.from({ length: MODEL_COUNT }), (_, model) => growTree(TREE_KINDS[Math.floor(model / FOREST.variants)]!, model % FOREST.variants, seed), 1);
      for (const band of BAND_NAMES) laid.set(band, yield* mappedPatiently(models, (model) => lay(band, model), 1));
    },
    isFull: () => laid.size === BAND_NAMES.length,
    draw: (pass, runs) => runs.reduce((triangles, { band, model, first, count }) => {
      const mesh = laid.get(band)![model]!;
      pass.setVertexBuffer(0, mesh.vertices);
      pass.setIndexBuffer(mesh.indices, 'uint32');
      pass.drawIndexed(mesh.count, count, 0, 0, first);
      return triangles + (mesh.count / 3) * count;
    }, 0),
  };
}
