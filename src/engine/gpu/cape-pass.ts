import { CAPE_INDEX_COUNT, CAPE_VERTICES, CAPE_VERTEX_FLOATS, capeIndices } from '../body/cape-cloth.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { capeWgsl } from './shaders/cape.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface CapePass {
  readonly upload: (vertices: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

export function createCapePass(device: GPUDevice, world: WorldResources, seed: number): CapePass {
  const module = device.createShaderModule({ label: 'cape', code: capeWgsl(seed) });
  const vertices = device.createBuffer({ label: 'cape vertices', size: CAPE_VERTICES * CAPE_VERTEX_FLOATS * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const indices = device.createBuffer({ label: 'cape indices', size: CAPE_INDEX_COUNT * 2, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(indices, 0, capeIndices() as Uint16Array<ArrayBuffer>);
  const pipeline = device.createRenderPipeline({
    label: 'cape',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout] }),
    vertex: {
      module,
      entryPoint: 'capeVertex',
      buffers: [
        {
          arrayStride: CAPE_VERTEX_FLOATS * 4,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x3' },
            { shaderLocation: 2, offset: 24, format: 'float32x2' },
          ],
        },
      ],
    },
    fragment: { module, entryPoint: 'capeFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    upload: (packed) => device.queue.writeBuffer(vertices, 0, packed as Float32Array<ArrayBuffer>),
    draw: (pass) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint16');
      pass.drawIndexed(CAPE_INDEX_COUNT);
    },
  };
}
