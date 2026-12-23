import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';
import { SKIRT_NODES, SKIRT_NODE_FLOATS } from '../body/coat-skirt.ts';
import { restNormals, FIGURE_VERTEX_BYTES, type FigureMesh } from '../body/figure-mesh.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { coatShellWgsl } from './shaders/coat-shell.wgsl.ts';
import { figureWgsl } from './shaders/figure.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

interface Drawn {
  readonly buffers: readonly GPUBuffer[];
  readonly indices: GPUBuffer;
  readonly indexFormat: GPUIndexFormat;
  readonly indexCount: number;
}

export interface FigurePass {
  readonly upload: (bones: Float32Array, skirtDrift: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder, wearsCoat: boolean) => void;
}

function vertexBuffer(device: GPUDevice, data: ArrayBufferView, label: string): GPUBuffer {
  const buffer = device.createBuffer({ label, size: Math.ceil(data.byteLength / 4) * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength);
  return buffer;
}

export function createFigurePass(device: GPUDevice, world: WorldResources, seed: number, mesh: FigureMesh, coat: FigureMesh, boneCount: number): FigurePass {
  const module = device.createShaderModule({ label: 'figure', code: figureWgsl(seed, boneCount) });
  const drawn = (shape: FigureMesh, label: string): Drawn => {
    const indices = device.createBuffer({ label: `${label} indices`, size: Math.ceil(shape.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(indices, 0, shape.indices.buffer, shape.indices.byteOffset, Math.ceil(shape.indices.byteLength / 4) * 4);
    return {
      buffers: [vertexBuffer(device, shape.positions, `${label} positions`), vertexBuffer(device, restNormals(shape), `${label} normals`), vertexBuffer(device, shape.attributes, `${label} skin`)],
      indices,
      indexFormat: shape.indices instanceof Uint16Array ? 'uint16' : 'uint32',
      indexCount: shape.indexCount,
    };
  };
  const bones = device.createBuffer({ label: 'figure bones', size: boneCount * DUAL_QUATERNION_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const skirt = device.createBuffer({ label: 'coat skirt drift', size: SKIRT_NODES * SKIRT_NODE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const carried = { visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } } as const;
  const boneLayout = device.createBindGroupLayout({ entries: [{ binding: 0, ...carried }, { binding: 1, ...carried }] });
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
  const garment = pipelineFor('coat', device.createShaderModule({ label: 'coat shell', code: coatShellWgsl(seed, boneCount) }), 'shellVertex', 'shellFragment');
  const figureShape = drawn(mesh, 'figure');
  const skin = { pipeline: body, shape: figureShape };
  const bareSkin = { pipeline: pipelineFor('bare figure', module, 'vertexMain', 'bareFragment'), shape: figureShape };
  const worn = { pipeline: garment, shape: drawn(coat, 'coat') };
  const boneGroup = device.createBindGroup({ layout: boneLayout, entries: [{ binding: 0, resource: { buffer: bones } }, { binding: 1, resource: { buffer: skirt } }] });

  return {
    upload: (frames, skirtDrift) => {
      device.queue.writeBuffer(bones, 0, frames.buffer, frames.byteOffset, frames.byteLength);
      device.queue.writeBuffer(skirt, 0, skirtDrift.buffer, skirtDrift.byteOffset, skirtDrift.byteLength);
    },
    draw: (pass, wearsCoat) => {
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, boneGroup);
      for (const layer of wearsCoat ? [skin, worn] : [bareSkin]) {
        pass.setPipeline(layer.pipeline);
        layer.shape.buffers.forEach((buffer, slot) => pass.setVertexBuffer(slot, buffer));
        pass.setIndexBuffer(layer.shape.indices, layer.shape.indexFormat);
        pass.drawIndexed(layer.shape.indexCount);
      }
    },
  };
}
