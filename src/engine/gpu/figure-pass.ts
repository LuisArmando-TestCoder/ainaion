import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';
import { restNormals, FIGURE_VERTEX_BYTES, type FigureMesh } from '../body/figure-mesh.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { robeShape } from '../body/robe-shape.ts';
import { coatShellWgsl } from './shaders/coat-shell.wgsl.ts';
import { figureWgsl } from './shaders/figure.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface FigurePass {
  readonly upload: (bones: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

function vertexBuffer(device: GPUDevice, data: ArrayBufferView, label: string): GPUBuffer {
  const buffer = device.createBuffer({ label, size: Math.ceil(data.byteLength / 4) * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength);
  return buffer;
}

export function createFigurePass(device: GPUDevice, world: WorldResources, seed: number, mesh: FigureMesh, boneCount: number): FigurePass {
  const module = device.createShaderModule({ label: 'figure', code: figureWgsl(seed, boneCount) });
  const positions = vertexBuffer(device, mesh.positions, 'figure positions');
  const normals = vertexBuffer(device, restNormals(mesh), 'figure normals');
  const attributes = vertexBuffer(device, mesh.attributes, 'figure skin');
  const robe = robeShape(mesh);
  const robePositions = vertexBuffer(device, robe.positions, 'robe positions');
  const robeNormals = vertexBuffer(device, robe.normals, 'robe normals');
  const indexFormat: GPUIndexFormat = mesh.indices instanceof Uint16Array ? 'uint16' : 'uint32';
  const indices = device.createBuffer({ label: 'figure indices', size: Math.ceil(mesh.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(indices, 0, mesh.indices.buffer, mesh.indices.byteOffset, Math.ceil(mesh.indices.byteLength / 4) * 4);
  const bones = device.createBuffer({ label: 'figure bones', size: boneCount * DUAL_QUATERNION_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const boneLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const pipelineFor = (label: string, shader: GPUShaderModule, vertex: string, fragment: string): GPURenderPipeline =>
    device.createRenderPipeline({
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, boneLayout] }),
      vertex: {
        module: shader,
        entryPoint: vertex,
        buffers: [
          { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] },
          { arrayStride: 12, attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x3' }] },
          {
            arrayStride: FIGURE_VERTEX_BYTES,
            attributes: [
              { shaderLocation: 2, offset: 0, format: 'unorm8x4' },
              { shaderLocation: 3, offset: 4, format: 'uint8x4' },
              { shaderLocation: 4, offset: 8, format: 'unorm8x4' },
            ],
          },
        ],
      },
      fragment: { module: shader, entryPoint: fragment, targets: [{ format: SCENE_FORMAT }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    });
  const body = pipelineFor('figure', module, 'vertexMain', 'fragmentMain');
  const coat = pipelineFor('coat shell', device.createShaderModule({ label: 'coat shell', code: coatShellWgsl(seed, boneCount) }), 'shellVertex', 'shellFragment');
  const boneGroup = device.createBindGroup({ layout: boneLayout, entries: [{ binding: 0, resource: { buffer: bones } }] });

  return {
    upload: (frames) => device.queue.writeBuffer(bones, 0, frames.buffer, frames.byteOffset, frames.byteLength),
    draw: (pass) => {
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, boneGroup);
      pass.setVertexBuffer(2, attributes);
      pass.setIndexBuffer(indices, indexFormat);
      const layers = [
        { pipeline: body, shape: [positions, normals] },
        { pipeline: coat, shape: [robePositions, robeNormals] },
      ] as const;
      for (const layer of layers) {
        pass.setPipeline(layer.pipeline);
        layer.shape.forEach((buffer, slot) => pass.setVertexBuffer(slot, buffer));
        pass.drawIndexed(mesh.indexCount);
      }
    },
  };
}
