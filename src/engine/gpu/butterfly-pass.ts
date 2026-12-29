/** @central Draws the red butterflies of the meadow paths. Their stretches of path are uploaded once; everything that moves is worked out by the shader. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { BUTTERFLY_FLOATS } from '../world/butterflies.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { BUTTERFLY_VERTICES, butterflyWgsl } from './shaders/butterfly.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface ButterflyPass {
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

export function createButterflyPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, stretches: Float32Array<ArrayBuffer>): ButterflyPass {
  const label = 'butterflies';
  const count = stretches.length / BUTTERFLY_FLOATS;
  if (count === 0) return { draw: () => undefined };
  const buffer = device.createBuffer({ label, size: stretches.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, stretches);
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
  const module = shaderOf(device, { label, code: butterflyWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'butterflyVertex' },
    fragment: { module, entryPoint: 'butterflyFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    draw: (pass) => {
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.draw(BUTTERFLY_VERTICES, count);
    },
  };
}
