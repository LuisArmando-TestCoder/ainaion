import type { Segment } from '../anim/gait.ts';
import { createCapsuleMesh } from './capsule-mesh.ts';
import { figureWgsl } from './shaders/figure.wgsl.ts';
import type { RenderTargets } from './render-targets.ts';

const MAX_SEGMENTS = 32;

export interface FigurePass {
  readonly upload: (segments: readonly Segment[]) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

export function createFigurePass(device: GPUDevice, targets: RenderTargets, frame: GPUBuffer, seed: number): FigurePass {
  const module = device.createShaderModule({ label: 'figure', code: figureWgsl(seed) });
  const mesh = createCapsuleMesh();
  const vertices = device.createBuffer({ size: mesh.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const indices = device.createBuffer({ size: Math.ceil(mesh.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vertices, 0, mesh.vertices);
  device.queue.writeBuffer(indices, 0, new Uint16Array([...mesh.indices, ...(mesh.indices.length % 2 ? [0] : [])]));
  const segmentData = new Float32Array(MAX_SEGMENTS * 8);
  const segmentBuffer = device.createBuffer({ size: segmentData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });

  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: {
      module,
      entryPoint: 'vertexMain',
      buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
    },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: targets.format }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: targets.depthFormat, depthWriteEnabled: true, depthCompare: 'greater' },
    multisample: { count: targets.sampleCount },
  });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frame } },
      { binding: 1, resource: { buffer: segmentBuffer } },
    ],
  });
  let count = 0;

  return {
    upload: (segments) => {
      count = Math.min(segments.length, MAX_SEGMENTS);
      segments.slice(0, count).forEach((segment, index) => {
        segmentData.set([...segment.from, segment.radius, ...segment.to, 0], index * 8);
      });
      device.queue.writeBuffer(segmentBuffer, 0, segmentData);
    },
    draw: (pass) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint16');
      pass.drawIndexed(mesh.indices.length, count);
    },
  };
}
