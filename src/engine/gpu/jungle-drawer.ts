/** @central Draws the jungle of the planetoid, square by square: the full body of a plant close by, a sparer one far off, each giant near the eyes by its own distance, and nothing for the squares behind the eyes or past where the kind is seen. From deep in the rift only the trees along its lip are drawn. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import { growSmallPlant } from '../mesh/roots/jungle-plants.ts';
import { growJungleTree } from '../mesh/roots/jungle-trees.ts';
import { JUNGLE_VERTEX_FLOATS, type PlantBody } from '../mesh/roots/plant-body.ts';
import type { TreeDetail } from '../mesh/roots/tree-trunk.ts';
import { type Jungle, JUNGLE_ROW_FLOATS, type JungleRun } from '../mesh/roots/jungle-sown.ts';
import { GORGE } from '../world/roots/gorge.ts';
import { JUNGLE, JUNGLE_KINDS, type JungleKind } from '../world/roots/jungle.ts';
import { isGiant, JUNGLE_TREES } from '../world/roots/jungle-trees.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { JUNGLE_WGSL } from './shaders/jungle.wgsl.ts';

export const JUNGLE_SEEN = { whole: 22, tree: { whole: 25, spare: 115, spreads: 18 }, sunk: 40, fromBelow: 300 } as const;

interface Body {
  readonly vertices: GPUBuffer;
  readonly triangles: GPUBuffer;
  readonly count: number;
}

export interface JungleDrawer {
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
}

export interface JunglePipelines {
  readonly trees: { readonly now: GPURenderPipeline };
  readonly plants: { readonly now: GPURenderPipeline };
}

export function createJunglePipelines(device: GPUDevice, layout: GPUBindGroupLayout): JunglePipelines {
  const module = device.createShaderModule({ label: 'jungle', code: JUNGLE_WGSL });
  const drawing = (label: string, isTree: boolean) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: {
      module,
      entryPoint: 'plantVertex',
      constants: { isTree: Number(isTree) },
      buffers: [
        { arrayStride: JUNGLE_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'snorm8x4' }, { shaderLocation: 3, offset: 28, format: 'unorm8x4' }] },
        { arrayStride: JUNGLE_ROW_FLOATS * 4, stepMode: 'instance', attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x4' }, { shaderLocation: 5, offset: 16, format: 'float32x4' }, { shaderLocation: 6, offset: 32, format: 'float32x4' }, { shaderLocation: 7, offset: 48, format: 'float32x4' }, { shaderLocation: 8, offset: 64, format: 'float32x4' }, { shaderLocation: 9, offset: 80, format: 'float32x4' }, { shaderLocation: 10, offset: 96, format: 'float32x4' }] },
      ],
    },
    fragment: { module, entryPoint: 'plantFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return { trees: drawing('jungle trees', true), plants: drawing('jungle plants', false) };
}

export function createJungleDrawer(device: GPUDevice, pipelines: JunglePipelines, space: RootSpace, { rows, runs }: Jungle): JungleDrawer {
  const filled = (bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label: 'jungle', size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const stored = ({ vertices, triangles }: PlantBody): Body => ({ vertices: filled(vertices, GPUBufferUsage.VERTEX), triangles: filled(triangles, GPUBufferUsage.INDEX), count: triangles.length });
  const bodiesOf = (kind: JungleKind, form: number): Readonly<Record<TreeDetail, Body>> => {
    if (isGiant(kind)) return { whole: stored(growJungleTree(kind, form, 'whole')), spare: stored(growJungleTree(kind, form, 'spare')), far: stored(growJungleTree(kind, form, 'far')) };
    const far = stored(growSmallPlant(kind, false));
    return { whole: stored(growSmallPlant(kind, true)), spare: far, far };
  };
  const bodies = new Map(JUNGLE_KINDS.map((kind) => [kind, Array.from({ length: isGiant(kind) ? JUNGLE_TREES[kind].forms : 1 }, (_, form) => bodiesOf(kind, form))]));
  const sown = filled(rows, GPUBufferUsage.VERTEX);
  return {
    draw: (pass, eye, planes) => {
      const { whole, sunk, fromBelow } = JUNGLE_SEEN;
      const farthest = eye[1] < GORGE.rim - sunk ? fromBelow : Infinity;
      const wanted = runs
        .map((run) => ({ run, metres: distanceBetween(run.centre, eye) - run.radius }))
        .filter(({ run: { kind, centre, radius }, metres }) => metres < Math.min(farthest, JUNGLE[kind].seen) && sphereTouches(planes, space.worldOf(centre), radius))
        .sort((a, b) => a.metres - b.metres);
      if (!wanted.length) return 0;
      let triangles = 0;
      pass.setVertexBuffer(1, sown);
      const put = (body: Body, first: number, count: number): void => {
        pass.setVertexBuffer(0, body.vertices);
        pass.setIndexBuffer(body.triangles, 'uint32');
        pass.drawIndexed(body.count, count, 0, 0, first);
        triangles += (body.count / 3) * count;
      };
      const putEach = ({ kind, form, first, count }: JungleRun): void => {
        for (let index = first; index < first + count; index++) {
          const [x, y, z, , size] = rows.subarray(index * JUNGLE_ROW_FLOATS, index * JUNGLE_ROW_FLOATS + 5) as unknown as [number, number, number, number, number];
          const { spreads, whole: near, spare } = JUNGLE_SEEN.tree;
          const middle = isGiant(kind) ? JUNGLE_TREES[kind].tall / 2 : 0;
          const metres = distanceBetween([x, y, z], eye);
          if (sphereTouches(planes, space.worldOf([x, y + middle * size, z]), (middle + spreads) * size)) put(bodies.get(kind)![form]![metres < near ? 'whole' : metres < spare ? 'spare' : 'far'], index, 1);
        }
      };
      const draws = (isTree: boolean): void => wanted.filter(({ run }) => isGiant(run.kind) === isTree).forEach(({ run, metres }) => {
        if (isTree && metres < JUNGLE_SEEN.tree.spare) putEach(run);
        else put(bodies.get(run.kind)![run.form]![metres < whole ? 'whole' : 'far'], run.first, run.count);
      });
      pass.setPipeline(pipelines.trees.now);
      draws(true);
      pass.setPipeline(pipelines.plants.now);
      draws(false);
      return triangles;
    },
  };
}
