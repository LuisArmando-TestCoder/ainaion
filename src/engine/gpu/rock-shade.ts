/** @central Draws the rocks around the being into the shade pictures, beside the trees, so that every surface that asks for leaf shade gets the shadow of the mesas too. */
import { length, scale, type Vec3 } from '../math/vec3.ts';
import type { Rock } from '../world/rocks.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import { createRockLists, ROCK_INSTANCE_FLOATS, type RockRun } from './rock-lists.ts';
import { ROCK_VERTEX_BUFFER, type RockShelf } from './rock-shelf.ts';
import { DEPTH_FORMAT } from './scene-targets.ts';
import { ROCK_CAST_WGSL } from './shaders/rock-cast.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface ShadeCaster {
  readonly grown?: (around: Vec3, layer: number) => number;
  readonly hasBuilt?: (around: Vec3) => boolean;
  readonly gather: (around: Vec3, sun: Vec3, layers: readonly number[]) => void;
  readonly draw: (pass: GPURenderPassEncoder, layer: number) => void;
}

const FARTHEST = Math.max(...TREE_SHADE.reaches) * Math.SQRT2 + TREE_SHADE.castsFrom;

export function createRockShade(device: GPUDevice, map: TreeShadeMap, rocks: readonly Rock[], shelf: RockShelf): ShadeCaster {
  const label = 'rock cast';
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const module = shaderOf(device, { label, code: ROCK_CAST_WGSL });
  const pipelines = TREE_SHADE.reaches.map((reach) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach }, buffers: [ROCK_VERTEX_BUFFER] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  }));
  const lists = createRockLists();
  const instances = createGrowingBuffer(device, 'casting rocks', GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
  let runs: readonly RockRun[] = [];
  let group: GPUBindGroup | undefined;
  return {
    gather: (around) => {
      runs = lists.sort(rocks, { eye: scale(around, 1 + TREE_SHADE.looksFrom / length(around)), planes: [], within: FARTHEST });
      if (runs.length === 0) return;
      const buffer = instances.atLeast(lists.count() * ROCK_INSTANCE_FLOATS * 4);
      device.queue.writeBuffer(buffer, 0, lists.data(), 0, lists.count() * ROCK_INSTANCE_FLOATS);
      group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: map.casting } }, { binding: 1, resource: { buffer } }] });
    },
    draw: (pass, layer) => {
      if (runs.length === 0 || !group) return;
      pass.setPipeline(pipelines[layer]!.now);
      pass.setBindGroup(0, group);
      shelf.draw(pass, runs);
    },
  };
}
