/** @central Draws every space whale in one instanced draw. Where they are comes from space-whale.ts for the moment shown, so every view of a frame agrees. */
import { whaleMesh } from '../mesh/whale-mesh.ts';
import { SOLID_VERTEX_FLOATS } from '../mesh/solid-mesh.ts';
import { packWhales, WHALE_FLOATS, WHALES } from '../world/space-whale.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { spaceWhaleWgsl } from './shaders/space-whale.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface SpaceWhalePass {
  readonly upload: (seconds: number) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

export function createSpaceWhalePass(device: GPUDevice, world: WorldResources, seed: number): SpaceWhalePass {
  const mesh = whaleMesh();
  const label = 'space whales';
  const module = device.createShaderModule({ label, code: spaceWhaleWgsl(seed) });
  const filled = (data: Float32Array | Uint32Array, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data as Float32Array<ArrayBuffer>);
    return buffer;
  };
  const poses = new Float32Array(WHALES.length * WHALE_FLOATS);
  const vertices = filled(mesh.vertices, GPUBufferUsage.VERTEX);
  const indices = filled(mesh.indices, GPUBufferUsage.INDEX);
  const uniform = filled(poses, GPUBufferUsage.UNIFORM);
  const layout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  const pipeline = device.createRenderPipeline({
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'whaleVertex', buffers: [{ arrayStride: SOLID_VERTEX_FLOATS * 4, attributes: [0, 1].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })) }] },
    fragment: { module, entryPoint: 'whaleFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    upload: (seconds) => {
      packWhales(seconds, poses);
      device.queue.writeBuffer(uniform, 0, poses);
    },
    draw: (pass) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      pass.drawIndexed(mesh.indices.length, WHALES.length);
    },
  };
}
