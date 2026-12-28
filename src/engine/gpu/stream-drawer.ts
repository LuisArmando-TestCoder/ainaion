/** @central Draws the stream of the rift over its bed, with whatever the mirrored view holds for it. An eye that the haze parts from the stream costs nothing. */
import { STREAM_MESH, streamMesh } from '../mesh/roots/stream-mesh.ts';
import { pastStream, RIFT_WATER } from '../world/roots/rift-water.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { INK_BLEND } from './clue-ink.ts';
import { createHeldMirror } from './held-mirror.ts';
import { renderPipeline } from './late-pipeline.ts';
import type { MirrorHeld } from './salt-mirror.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { RIFT_STREAM_WGSL } from './shaders/rift-stream.wgsl.ts';

export const STREAM_SEEN = { within: 260 } as const;

export interface StreamDrawer {
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot) => number;
}

export function createStreamDrawer(device: GPUDevice, own: GPUBindGroupLayout, sampler: GPUSampler): StreamDrawer {
  const label = 'rift stream';
  const { corners, triangles } = streamMesh();
  const laid = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const [vertices, indices] = [laid(corners, GPUBufferUsage.VERTEX), laid(triangles, GPUBufferUsage.INDEX)];
  const mirror = createHeldMirror(device, label, sampler);
  const module = device.createShaderModule({ label, code: RIFT_STREAM_WGSL });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own, mirror.layout] }),
    vertex: { module, entryPoint: 'streamVertex', buffers: [{ arrayStride: STREAM_MESH.floats * 4, attributes: [0, 1, 2].map((slot) => ({ shaderLocation: slot, offset: slot * 8, format: 'float32x2' as const })) }] },
    fragment: { module, entryPoint: 'streamFragment', targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    mirrorIn: mirror.mirrorIn,
    draw: (pass, [x, y, z]) => {
      if (y < RIFT_WATER.level || pastStream(x, z) > STREAM_SEEN.within) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(1, mirror.group());
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      pass.drawIndexed(triangles.length);
      return triangles.length / 3;
    },
  };
}
