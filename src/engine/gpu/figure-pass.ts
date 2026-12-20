import type { Capsule } from '../body/shapes.ts';
import { createCapsuleMesh } from './capsule-mesh.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { figureWgsl } from './shaders/figure.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

const MAX_SEGMENTS = 32;

export interface FigurePass {
  readonly upload: (segments: readonly Capsule[]) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

export function createFigurePass(device: GPUDevice, world: WorldResources, seed: number): FigurePass {
  const module = device.createShaderModule({ label: 'figure', code: figureWgsl(seed) });
  const mesh = createCapsuleMesh();
  const vertices = device.createBuffer({ size: mesh.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const indices = device.createBuffer({ size: mesh.indices.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vertices, 0, mesh.vertices);
  device.queue.writeBuffer(indices, 0, mesh.indices);
  const segmentData = new Float32Array(MAX_SEGMENTS * 8);
  const segmentBuffer = device.createBuffer({ size: segmentData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const segmentLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }],
  });
  const pipeline = device.createRenderPipeline({
    label: 'figure',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, segmentLayout] }),
    vertex: {
      module,
      entryPoint: 'vertexMain',
      buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
    },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const segmentGroup = device.createBindGroup({ layout: segmentLayout, entries: [{ binding: 0, resource: { buffer: segmentBuffer } }] });
  let count = 0;

  return {
    upload: (segments) => {
      count = Math.min(segments.length, MAX_SEGMENTS);
      segments.slice(0, count).forEach((segment, index) => segmentData.set([...segment.from, segment.radiusFrom, ...segment.to, segment.radiusTo], index * 8));
      device.queue.writeBuffer(segmentBuffer, 0, segmentData);
    },
    draw: (pass) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, segmentGroup);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint16');
      pass.drawIndexed(mesh.indices.length, count);
    },
  };
}
