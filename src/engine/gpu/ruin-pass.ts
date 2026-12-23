/** @central Draws the ruins: one static vertex buffer of greedy-meshed stone, lit like every other surface and written to depth so the being, the grass and the sky sort around it. */
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { ruinWgsl } from './shaders/ruin.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface RuinVertices {
  readonly vertices: Float32Array;
  readonly vertexCount: number;
}

export interface RuinPass {
  readonly draw: (pass: GPURenderPassEncoder) => number;
}

const FLOAT_BYTES = 4;
const VERTEX_BYTES = 10 * FLOAT_BYTES;

export function createRuinPass(device: GPUDevice, world: WorldResources, seed: number, mesh: RuinVertices): RuinPass {
  const module = device.createShaderModule({ label: 'ruins', code: ruinWgsl(seed) });
  const vertices = device.createBuffer({ label: 'ruin vertices', size: Math.max(VERTEX_BYTES, mesh.vertices.byteLength), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vertices, 0, mesh.vertices as Float32Array<ArrayBuffer>);
  const pipeline = device.createRenderPipeline({
    label: 'ruins',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout] }),
    vertex: {
      module,
      entryPoint: 'ruinVertex',
      buffers: [
        {
          arrayStride: VERTEX_BYTES,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 3 * FLOAT_BYTES, format: 'float32x3' },
            { shaderLocation: 2, offset: 6 * FLOAT_BYTES, format: 'float32x3' },
            { shaderLocation: 3, offset: 9 * FLOAT_BYTES, format: 'float32' },
          ],
        },
      ],
    },
    fragment: { module, entryPoint: 'ruinFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });

  return {
    draw: (pass) => {
      if (mesh.vertexCount === 0) return 0;
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setVertexBuffer(0, vertices);
      pass.draw(mesh.vertexCount);
      return mesh.vertexCount / 3;
    },
  };
}
