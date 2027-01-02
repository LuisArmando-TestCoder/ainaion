/** @central Holds the mesh of every tree model in every band. No tree is drawn until every mesh is laid, because a tree that borrows the mesh of a farther band shows leaves many times too large up close. Only the closest band is laid as it is observed: its leaves are as large as those of the near one, so a model stands in its near mesh until `layCloser` has answered, which is asked once a tree of that model comes within the near band. */
import { mappedPatiently, type Patient } from '../math/patience.ts';
import { growTree, treeMeshPatiently, type GrownTree } from '../mesh/forest/tree-model.ts';
import { type TreeParts, treePartsOf } from '../mesh/forest/tree-parts.ts';
import { TREE_VERTEX, type TreeMesh } from '../mesh/forest/tree-brush.ts';
import { BAND_NAMES, FOREST, TREE_KINDS, type Band, type TreeKind } from '../world/forest.ts';
import { MODEL_COUNT, type TreeRun } from './forest-lists.ts';

export const TREE_VERTEX_BUFFER: GPUVertexBufferLayout = {
  arrayStride: TREE_VERTEX.bytes,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: TREE_VERTEX.offset, format: 'snorm16x4' },
    { shaderLocation: 2, offset: TREE_VERTEX.normal, format: 'snorm8x4' },
    { shaderLocation: 3, offset: TREE_VERTEX.paint, format: 'unorm8x4' },
    { shaderLocation: 4, offset: TREE_VERTEX.traits, format: 'uint8x4' },
    { shaderLocation: 5, offset: TREE_VERTEX.gives, format: 'float32' },
  ],
};

export type { TreeMesh };

interface Laid {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
}

export interface TreeModel {
  readonly kind: TreeKind;
  readonly variant: number;
  readonly seed: number;
}

export type LayCloser = (model: TreeModel) => Promise<TreeMesh>;

const LAID_WHEN_OBSERVED: Band = 'close';
const STANDS_IN: Band = 'near';
const LAID_AT_ONCE = BAND_NAMES.filter((band) => band !== LAID_WHEN_OBSERVED);

const modelAt = (model: number): Pick<TreeModel, 'kind' | 'variant'> => ({ kind: TREE_KINDS[Math.floor(model / FOREST.variants)]!, variant: model % FOREST.variants });

export interface ForestShelf {
  readonly fill: () => Patient<void>;
  readonly isFull: () => boolean;
  readonly partsOf: (model: number) => TreeParts;
  readonly draw: (pass: GPURenderPassEncoder, runs: readonly TreeRun[]) => number;
}

export function createForestShelf(device: GPUDevice, seed: number, layCloser?: LayCloser): ForestShelf {
  const filled = (label: string, data: ArrayBufferLike, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data as ArrayBuffer);
    return buffer;
  };
  const shelved = ({ vertices, indices }: TreeMesh): Laid => ({ vertices: filled('tree vertices', vertices, GPUBufferUsage.VERTEX), indices: filled('tree indices', indices.buffer, GPUBufferUsage.INDEX), count: indices.length });
  const laid = new Map<Band, readonly Laid[]>();
  const parted: TreeParts[] = [];
  const closest = new Map<number, Laid | undefined>();
  const askCloser = (model: number): void => {
    if (!layCloser || closest.has(model)) return;
    closest.set(model, undefined);
    layCloser({ ...modelAt(model), seed }).then((mesh) => closest.set(model, shelved(mesh)), () => undefined);
  };
  const meshFor = (band: Band, model: number): Laid => {
    if (band === LAID_WHEN_OBSERVED || band === STANDS_IN) askCloser(model);
    return (band === LAID_WHEN_OBSERVED && closest.get(model)) || laid.get(band === LAID_WHEN_OBSERVED ? STANDS_IN : band)![model]!;
  };
  return {
    fill: function* () {
      const grown = yield* mappedPatiently(Array.from({ length: MODEL_COUNT }), (_, model): GrownTree => growTree(modelAt(model).kind, modelAt(model).variant, seed), 1);
      const shelves = new Map(LAID_AT_ONCE.map((band) => [band, [] as Laid[]]));
      for (const tree of grown) {
        const meshes = {} as Record<Band, TreeMesh>;
        for (const band of LAID_AT_ONCE) {
          meshes[band] = yield* treeMeshPatiently(tree, band);
          shelves.get(band)!.push(shelved(meshes[band]));
        }
        parted.push(treePartsOf(meshes));
        yield;
      }
      shelves.forEach((meshes, band) => laid.set(band, meshes));
    },
    partsOf: (model) => parted[model]!,
    isFull: () => laid.size === LAID_AT_ONCE.length,
    draw: (pass, runs) => runs.reduce((triangles, { band, model, first, count }) => {
      const mesh = meshFor(band, model);
      pass.setVertexBuffer(0, mesh.vertices);
      pass.setIndexBuffer(mesh.indices, 'uint32');
      pass.drawIndexed(mesh.count, count, 0, 0, first);
      return triangles + (mesh.count / 3) * count;
    }, 0),
  };
}
