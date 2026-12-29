/** @central Draws the rocks of one view: canyon formations, mossy mountains and loose stones, each run of one model in one instanced draw. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { sidePlanes } from '../math/frustum.ts';
import type { Rock } from '../world/rocks.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import { createRockLists, ROCK_INSTANCE_FLOATS, type RockRun } from './rock-lists.ts';
import { ROCK_VERTEX_BUFFER, type RockShelf } from './rock-shelf.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { rockWgsl } from './shaders/rock.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface RockPass {
  readonly sort: (view: FrameView) => void;
  readonly draw: (pass: GPURenderPassEncoder) => number;
}

export interface RockPainter {
  readonly pass: () => RockPass;
}

export function createRockPainter(device: GPUDevice, world: WorldResources, plan: PlanetPlan, rocks: readonly Rock[], shelf: RockShelf): RockPainter {
  const label = 'rocks';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const module = shaderOf(device, { label, code: rockWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'rockVertex', buffers: [ROCK_VERTEX_BUFFER] },
    fragment: { module, entryPoint: 'rockFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    pass: () => {
      const lists = createRockLists();
      const instances = createGrowingBuffer(device, label, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      let runs: readonly RockRun[] = [];
      let group: GPUBindGroup | undefined;
      return {
        sort: (view) => {
          runs = lists.sort(rocks, { eye: view.camera, planes: [...sidePlanes(view.viewProjection), view.clip] });
          if (runs.length === 0) return;
          const buffer = instances.atLeast(lists.count() * ROCK_INSTANCE_FLOATS * 4);
          device.queue.writeBuffer(buffer, 0, lists.data(), 0, lists.count() * ROCK_INSTANCE_FLOATS);
          group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
        },
        draw: (pass) => {
          if (runs.length === 0 || !group) return 0;
          pass.setPipeline(pipeline.now);
          pass.setBindGroup(0, world.group);
          pass.setBindGroup(1, group);
          return shelf.draw(pass, runs);
        },
      };
    },
  };
}
