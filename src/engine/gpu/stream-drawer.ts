/** @central Draws the running waters under the plateau, the brooks and falls of the rift and of the caves with the lakes they end in, over their beds and with whatever the mirrored view holds for them. A piece that is out of the picture, hidden by rock or lost in the haze costs nothing. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { CaveWaters } from '../mesh/roots/stream-mesh.ts';
import { RIVER_MESH, type RiverPiece } from '../mesh/river-mesh.ts';
import type { HidesBall } from '../world/roots/out-of-sight.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { INK_BLEND } from './clue-ink.ts';
import { createHeldMirror } from './held-mirror.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import type { MirrorHeld } from './salt-mirror.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { RIFT_STREAM_WGSL } from './shaders/rift-stream.wgsl.ts';

export const STREAM_SEEN = { within: 260 } as const;

export interface StreamDrawer {
  readonly fill: (waters: CaveWaters) => void;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[], hides: HidesBall) => number;
}

interface Laid {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly pieces: readonly (RiverPiece & { readonly world: Vec3 })[];
}

export function createStreamDrawer(device: GPUDevice, own: GPUBindGroupLayout, sampler: GPUSampler, space: Pick<RootSpace, 'worldOf'>): StreamDrawer {
  const label = 'rift stream';
  const laid = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  let bodies: readonly Laid[] = [];
  const mirror = createHeldMirror(device, label, sampler);
  const module = shaderOf(device, { label, code: RIFT_STREAM_WGSL });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own, mirror.layout] }),
    vertex: { module, entryPoint: 'streamVertex', buffers: [{ arrayStride: RIVER_MESH.floats * 4, attributes: [...[0, 1, 2].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })), { shaderLocation: 3, offset: 48, format: 'float32x2' }] }] },
    fragment: { module, entryPoint: 'streamFragment', targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    fill: ({ caves, rift }) => {
      bodies = [caves, rift].map(({ body: { corners, triangles, pieces } }) => ({
        vertices: laid(corners, GPUBufferUsage.VERTEX),
        indices: laid(triangles, GPUBufferUsage.INDEX),
        pieces: pieces.map((piece) => ({ ...piece, world: space.worldOf(piece.middle) })),
      }));
    },
    mirrorIn: mirror.mirrorIn,
    draw: (pass, eye, planes, hides) => {
      const isSeen = ({ middle, reach, world }: Laid['pieces'][number]): boolean => distanceBetween(middle, eye) - reach < STREAM_SEEN.within && !hides(middle, reach) && sphereTouches(planes, world, reach);
      const shown = bodies.map((body) => ({ ...body, pieces: body.pieces.filter(isSeen) })).filter(({ pieces }) => pieces.length > 0);
      if (shown.length === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(1, mirror.group());
      return shown.reduce((sum, { vertices, indices, pieces }) => {
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        pieces.forEach(({ first, count }) => pass.drawIndexed(count, 1, first));
        return sum + pieces.reduce((triangles, { count }) => triangles + count / 3, 0);
      }, 0);
    },
  };
}
