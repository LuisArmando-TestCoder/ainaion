/** @central Draws the meadow trees of one view. Each view sorts the planted trees into its own lists, a compute step gives every listed tree its wind and sunlight, and one instanced draw follows for each model in each band. FOREST_DRAW holds how much nearer the bands move when the machine struggles, and how slowly, so a change of sharpness never swaps many trees at once. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { sidePlanes } from '../math/frustum.ts';
import { bandShare } from '../world/forest.ts';
import { createTreeLists, easedReach, type TreeRun } from './forest-lists.ts';
import { TREE_VERTEX_BUFFER, type ForestShelf } from './forest-shelf.ts';
import { gritSampler } from './grit-bake.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { forestDrawWgsl, forestStateWgsl, INSTANCE_FLOATS, STATE_FLOATS, STATE_GROUP } from './shaders/forest.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { computePipeline, type Late, renderPipeline, shaderOf } from './late-pipeline.ts';

export const FOREST_DRAW = { bandsWhenStruggling: 0.6, bandsMovePerSecond: 0.08 } as const;

export interface ForestPass {
  readonly sort: (view: FrameView) => void;
  readonly stir: (pass: GPUComputePassEncoder) => void;
  readonly draw: (pass: GPURenderPassEncoder) => number;
}

export interface ForestPainter {
  readonly passFor: (shelf: ForestShelf) => ForestPass;
}

export function createForestPainter(device: GPUDevice, world: WorldResources, plan: PlanetPlan, grit: GPUTexture): ForestPainter {
  const { VERTEX, FRAGMENT, COMPUTE } = GPUShaderStage;
  const stirring = device.createBindGroupLayout({
    label: 'forest state',
    entries: [
      { binding: 0, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: COMPUTE, buffer: { type: 'storage' } },
      { binding: 2, visibility: COMPUTE, buffer: { type: 'uniform' } },
    ],
  });
  const drawing = device.createBindGroupLayout({
    label: 'forest',
    entries: [
      { binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: FRAGMENT, texture: { viewDimension: '3d' } },
      { binding: 3, visibility: FRAGMENT, sampler: {} },
    ],
  });
  const gritty = [grit.createView(), gritSampler(device)].map((resource, place) => ({ binding: 2 + place, resource }));
  const stir = computePipeline(device, {
    label: 'forest state',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, stirring] }),
    compute: { module: shaderOf(device, { label: 'forest state', code: forestStateWgsl(plan) }), entryPoint: 'stateOfTrees' },
  });
  const module = shaderOf(device, { label: 'forest', code: forestDrawWgsl(plan) });
  const paintWith = (entryPoint: string): Late<GPURenderPipeline> => renderPipeline(device, {
    label: 'forest',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, drawing] }),
    vertex: { module, entryPoint: 'treeVertex', buffers: [TREE_VERTEX_BUFFER] },
    fragment: { module, entryPoint, targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const paints = [{ isVeiling: false, pipeline: paintWith('treeFragment') }, { isVeiling: true, pipeline: paintWith('veilFragment') }];

  return {
    passFor: (shelf) => {
      const lists = createTreeLists();
      const instances = createGrowingBuffer(device, 'forest trees', GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      const states = createGrowingBuffer(device, 'forest states', GPUBufferUsage.STORAGE);
      const counted = device.createBuffer({ label: 'forest count', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      let runs: readonly TreeRun[] = [];
      let drawn: GPUBindGroup | undefined;
      let stirred: GPUBindGroup | undefined;
      let bands: { readonly reach: number; readonly seconds: number } | undefined;
      return {
        sort: (view) => {
          const wanted = FOREST_DRAW.bandsWhenStruggling + (1 - FOREST_DRAW.bandsWhenStruggling) * view.detail;
          bands = { reach: easedReach(bands, wanted, view.seconds, FOREST_DRAW.bandsMovePerSecond), seconds: view.seconds };
          const { reach } = bands;
          runs = lists.sort(view.trees, { eye: view.camera, planes: [...sidePlanes(view.viewProjection), view.clip], being: view.walker, bandOf: (metres, band) => bandShare(band, metres / reach) });
          const count = lists.count();
          if (count === 0) return;
          const trees = { buffer: instances.atLeast(count * INSTANCE_FLOATS * 4) };
          const state = { buffer: states.atLeast(count * STATE_FLOATS * 4) };
          device.queue.writeBuffer(trees.buffer, 0, lists.data(), 0, count * INSTANCE_FLOATS);
          device.queue.writeBuffer(counted, 0, new Uint32Array([count, 0, 0, 0]));
          stirred = device.createBindGroup({ layout: stirring, entries: [{ binding: 0, resource: trees }, { binding: 1, resource: state }, { binding: 2, resource: { buffer: counted } }] });
          drawn = device.createBindGroup({ layout: drawing, entries: [{ binding: 0, resource: trees }, { binding: 1, resource: state }, ...gritty] });
        },
        stir: (pass) => {
          if (lists.count() === 0 || !stirred) return;
          pass.setPipeline(stir.now);
          pass.setBindGroup(0, world.group);
          pass.setBindGroup(1, stirred);
          pass.dispatchWorkgroups(Math.ceil(lists.count() / STATE_GROUP));
        },
        draw: (pass) => {
          if (runs.length === 0 || !drawn) return 0;
          pass.setBindGroup(0, world.group);
          pass.setBindGroup(1, drawn);
          return paints.reduce((triangles, { isVeiling, pipeline }) => {
            pass.setPipeline(pipeline.now);
            return triangles + shelf.draw(pass, runs.filter((run) => run.isVeiling === isVeiling));
          }, 0);
        },
      };
    },
  };
}
