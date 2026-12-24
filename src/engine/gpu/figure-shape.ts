/** @central The being's shape on the GPU: its mesh and the bones that pose it. It is uploaded once and shared by everyone who draws the being, the world and the white room. */
import { restNormals, FIGURE_VERTEX_BYTES, type FigureMesh } from '../body/figure-mesh.ts';
import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';

export interface FigureShape {
  readonly boneCount: number;
  readonly boneLayout: GPUBindGroupLayout;
  readonly boneGroup: GPUBindGroup;
  readonly pose: (bones: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

export const FIGURE_VERTEX_BUFFERS: readonly GPUVertexBufferLayout[] = [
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
];

export function createFigureShape(device: GPUDevice, mesh: FigureMesh, boneCount: number): FigureShape {
  const filled = (label: string, data: ArrayBufferView, usage: GPUBufferUsageFlags): GPUBuffer => {
    const size = Math.ceil(data.byteLength / 4) * 4;
    const buffer = device.createBuffer({ label, size, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, size);
    return buffer;
  };
  const buffers = [filled('figure positions', mesh.positions, GPUBufferUsage.VERTEX), filled('figure normals', restNormals(mesh), GPUBufferUsage.VERTEX), filled('figure skin', mesh.attributes, GPUBufferUsage.VERTEX)];
  const indices = filled('figure indices', mesh.indices, GPUBufferUsage.INDEX);
  const bones = device.createBuffer({ label: 'figure bones', size: boneCount * DUAL_QUATERNION_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const boneLayout = device.createBindGroupLayout({ label: 'figure bones', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  return {
    boneCount,
    boneLayout,
    boneGroup: device.createBindGroup({ layout: boneLayout, entries: [{ binding: 0, resource: { buffer: bones } }] }),
    pose: (frames) => device.queue.writeBuffer(bones, 0, frames.buffer, frames.byteOffset, frames.byteLength),
    draw: (pass) => {
      buffers.forEach((buffer, slot) => pass.setVertexBuffer(slot, buffer));
      pass.setIndexBuffer(indices, mesh.indices instanceof Uint16Array ? 'uint16' : 'uint32');
      pass.drawIndexed(mesh.indexCount);
    },
  };
}
