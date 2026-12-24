/** @central Holds the mesh of every tree model in every band. The far bands of all models are grown before the first picture; the closer ones, which cost more, are laid one a frame, and a tree whose own mesh is not ready yet borrows the next coarser one. */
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

const READY_AT_ONCE: readonly Band[] = ['speck', 'far'];

interface Laid {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
}

export interface ForestShelf {
  readonly layNext: () => boolean;
  readonly draw: (pass: GPURenderPassEncoder, runs: readonly TreeRun[]) => number;
}

export function createForestShelf(device: GPUDevice, seed: number): ForestShelf {
  const models: readonly GrownTree[] = Array.from({ length: MODEL_COUNT }, (_, model) => growTree(TREE_KINDS[Math.floor(model / FOREST.variants)]!, model % FOREST.variants, seed));
  const laid = new Map<Band, (Laid | undefined)[]>(BAND_NAMES.map((band) => [band, []]));
  const filled = (label: string, data: ArrayBufferLike, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data as ArrayBuffer);
    return buffer;
  };
  const lay = (band: Band, model: number): void => {
    const { vertices, indices } = treeMesh(models[model]!, band);
    laid.get(band)![model] = { vertices: filled('tree vertices', vertices, GPUBufferUsage.VERTEX), indices: filled('tree indices', indices.buffer, GPUBufferUsage.INDEX), count: indices.length };
  };
  const everyModel = (band: Band): readonly (readonly [Band, number])[] => models.map((_, model) => [band, model] as const);
  READY_AT_ONCE.flatMap(everyModel).forEach(([band, model]) => lay(band, model));
  const waiting = BAND_NAMES.filter((band) => !READY_AT_ONCE.includes(band)).reverse().flatMap(everyModel);
  const meshFor = (band: Band, model: number): Laid => BAND_NAMES.slice(BAND_NAMES.indexOf(band)).map((each) => laid.get(each)![model]).find((mesh) => mesh !== undefined)!;
  return {
    layNext: () => {
      const next = waiting.shift();
      if (next) lay(...next);
      return next !== undefined;
    },
    draw: (pass, runs) => runs.reduce((triangles, { band, model, first, count }) => {
      const mesh = meshFor(band, model);
      pass.setVertexBuffer(0, mesh.vertices);
      pass.setIndexBuffer(mesh.indices, 'uint32');
      pass.drawIndexed(mesh.count, count, 0, 0, first);
      return triangles + (mesh.count / 3) * count;
    }, 0),
  };
}
