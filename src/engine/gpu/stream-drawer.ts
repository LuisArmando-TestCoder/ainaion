/** @central Draws the stream of the rift and the river of the far caves over their beds, with whatever the mirrored view holds for them. An eye that the haze or the rock parts from a water draws none of it. */
import { STREAM_MESH, type StreamMesh, streamMesh } from '../mesh/roots/stream-mesh.ts';
import { FAR_WATER } from '../world/roots/far-water.ts';
import { seesFarHalls } from '../world/roots/far-sight.ts';
import { pastStream, RIFT_WATER } from '../world/roots/rift-water.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { INK_BLEND } from './clue-ink.ts';
import { createHeldMirror } from './held-mirror.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import type { MirrorHeld } from './salt-mirror.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { RIFT_STREAM_WGSL } from './shaders/rift-stream.wgsl.ts';

export const STREAM_SEEN = { within: 260 } as const;

export interface StreamDrawer {
  readonly fill: (farRiver: StreamMesh) => void;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot) => number;
}

export function createStreamDrawer(device: GPUDevice, own: GPUBindGroupLayout, sampler: GPUSampler): StreamDrawer {
  const label = 'rift stream';
  const laid = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const sheetOf = ({ corners, triangles }: StreamMesh, isSeen: (eye: Spot) => boolean) => ({ vertices: laid(corners, GPUBufferUsage.VERTEX), indices: laid(triangles, GPUBufferUsage.INDEX), count: triangles.length, isSeen });
  let sheets = [
    sheetOf(streamMesh(), ([x, y, z]) => y >= RIFT_WATER.level && pastStream(x, z) <= STREAM_SEEN.within),
  ];
  const mirror = createHeldMirror(device, label, sampler);
  const module = shaderOf(device, { label, code: RIFT_STREAM_WGSL });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own, mirror.layout] }),
    vertex: { module, entryPoint: 'streamVertex', buffers: [{ arrayStride: STREAM_MESH.floats * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }, { shaderLocation: 2, offset: 20, format: 'float32x2' }] }] },
    fragment: { module, entryPoint: 'streamFragment', targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    fill: (farRiver) => {
      sheets = [sheets[0]!, sheetOf(farRiver, (eye) => eye[1] >= FAR_WATER.level && seesFarHalls(eye))];
    },
    mirrorIn: mirror.mirrorIn,
    draw: (pass, eye) => {
      const seen = sheets.filter(({ isSeen }) => isSeen(eye));
      if (seen.length === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(1, mirror.group());
      for (const { vertices, indices, count } of seen) {
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        pass.drawIndexed(count);
      }
      return seen.reduce((sum, { count }) => sum + count / 3, 0);
    },
  };
}
