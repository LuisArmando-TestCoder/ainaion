/** @central Draws whoever became human: the mesh of the body it wears, taken from the one FigureShape, once per copy. The body may be another one in every picture. */
import type { BodyName } from '../body/bodies.ts';
import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FIGURE_VERTEX_BUFFERS, type FigureShape } from './figure-shape.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { HUMAN_COPIES, humanWgsl } from './shaders/human.wgsl.ts';
import type { HumanCopy } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export interface HumanPass {
  readonly upload: (copies: readonly HumanCopy[]) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

const COPY_FLOATS = 8;

export function createHumanPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shape: FigureShape): HumanPass {
  const label = 'human';
  const boneBytes = shape.boneCount * DUAL_QUATERNION_FLOATS * 4;
  const bones = device.createBuffer({ label, size: boneBytes * HUMAN_COPIES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const copyData = new Float32Array(COPY_FLOATS * HUMAN_COPIES);
  const copies = device.createBuffer({ label, size: copyData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    ],
  });
  const module = shaderOf(device, { label, code: humanWgsl(plan, shape.boneCount) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'humanVertex', buffers: [...FIGURE_VERTEX_BUFFERS] },
    fragment: { module, entryPoint: 'humanFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: bones } }, { binding: 1, resource: { buffer: copies } }] });
  let worn: BodyName | undefined;
  let count = 0;
  return {
    upload: (shown) => {
      count = Math.min(shown.length, HUMAN_COPIES);
      worn = shown[0]?.body;
      if (count === 0) return;
      shown.slice(0, count).forEach(({ bones: turns, clip, coated }, copy) => {
        device.queue.writeBuffer(bones, copy * boneBytes, turns as Float32Array<ArrayBuffer>);
        copyData.set([...clip, coated, 0, 0, 0], copy * COPY_FLOATS);
      });
      device.queue.writeBuffer(copies, 0, copyData);
    },
    draw: (pass) => {
      if (!worn) return;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      shape.drawCopies(pass, worn, count);
    },
  };
}
