/** @central What everything that casts from the land of roots shares: the frame it stands in, the group that holds it and the pipeline that keeps nothing but depth. */
import type { RootSpace } from '../world/roots/root-space.ts';
import { ROOT_SPACE } from '../world/roots/root-space.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT } from './scene-targets.ts';
import { ROOTS_FRAME } from './shaders/roots.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';

export interface RootsCast {
  readonly group: GPUBindGroup;
  readonly pipeline: (constants: Record<string, number>, buffers: GPUVertexBufferLayout[]) => Late<GPURenderPipeline>;
}

export function createRootsCast(device: GPUDevice, { casting }: TreeShadeMap, space: RootSpace, label: string, code: string, more: readonly GPUBindGroupLayout[] = []): RootsCast {
  const layout = device.createBindGroupLayout({ label, entries: [0, 1].map((binding) => ({ binding, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } })) });
  const placed = device.createBuffer({ label, size: ROOTS_FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const place = new Float32Array(ROOTS_FRAME.floats);
  place.set([...space.up, ROOT_SPACE.radius], ROOTS_FRAME.offsets.up);
  place.set(space.across, ROOTS_FRAME.offsets.across);
  place.set(space.inward, ROOTS_FRAME.offsets.inward);
  device.queue.writeBuffer(placed, 0, place);
  const module = shaderOf(device, { label, code });
  return {
    group: device.createBindGroup({ label, layout, entries: [casting, placed].map((buffer, binding) => ({ binding, resource: { buffer } })) }),
    pipeline: (constants, buffers) => renderPipeline(device, {
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, ...more] }),
      vertex: { module, entryPoint: 'castVertex', constants, buffers },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    }),
  };
}
