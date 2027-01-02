/** @central Draws the running waters under the plateau, the brooks and falls of the rift and of the caves with the lakes they end in, over their beds and with whatever the mirrored view holds for them. A piece that is out of the picture, hidden by rock or lost in the haze costs nothing. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { CaveWaters } from '../mesh/roots/stream-mesh.ts';
import { farthestFirst, type RiverPiece } from '../mesh/river-mesh.ts';
import type { HidesBall } from '../world/roots/out-of-sight.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { LevelWater } from '../world/water-in-picture.ts';
import { createHeldMirror } from './held-mirror.ts';
import { shaderOf } from './late-pipeline.ts';
import type { MirrorHeld } from './salt-mirror.ts';
import { RIFT_STREAM_WGSL } from './shaders/rift-stream.wgsl.ts';
import { createWaterPipelines } from './water-pipelines.ts';

export const STREAM_SEEN = { within: 260 } as const;

export interface StreamDrawer {
  readonly fill: (waters: CaveWaters) => void;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly shownFrom: (eye: Spot, planes: readonly Plane[], hides: HidesBall) => readonly LevelWater[];
  readonly draw: (overGround: () => GPURenderPassEncoder, own: GPUBindGroup, eye: Spot, planes: readonly Plane[], hides: HidesBall) => number;
}

interface Laid {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly pieces: readonly (RiverPiece & { readonly world: Vec3 })[];
}

const seenFrom = (eye: Spot, planes: readonly Plane[], hides: HidesBall) => ({ middle, reach, world }: Laid['pieces'][number]): boolean =>
  distanceBetween(middle, eye) - reach < STREAM_SEEN.within && sphereTouches(planes, world, reach) && !hides(middle, reach);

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
  const pipelineOf = createWaterPipelines(device, { label, module, vertex: 'streamVertex', fragment: 'streamFragment', layouts: [own, mirror.layout] });
  return {
    fill: ({ caves, rift }) => {
      bodies = [caves, rift].map(({ body: { corners, triangles, pieces } }) => ({
        vertices: laid(corners, GPUBufferUsage.VERTEX),
        indices: laid(triangles, GPUBufferUsage.INDEX),
        pieces: pieces.map((piece) => ({ ...piece, world: space.worldOf(piece.middle) })),
      }));
    },
    mirrorIn: mirror.mirrorIn,
    shownFrom: (eye, planes, hides) => bodies.flatMap(({ pieces }) => pieces.filter((piece) => !piece.isFalling && seenFrom(eye, planes, hides)(piece)).map(({ world, reach }) => ({ middle: world, reach }))),
    draw: (overGround, ownGroup, eye, planes, hides) => {
      const shown = bodies.map((body) => ({ ...body, pieces: farthestFirst(body.pieces.filter(seenFrom(eye, planes, hides)), eye) })).filter(({ pieces }) => pieces.length > 0);
      if (shown.length === 0) return 0;
      const pass = overGround();
      pass.setBindGroup(0, ownGroup);
      pass.setBindGroup(1, mirror.group());
      return shown.reduce((sum, { vertices, indices, pieces }) => {
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        return pieces.reduce((triangles, piece) => {
          pass.setPipeline(pipelineOf(piece));
          pass.drawIndexed(piece.count, 1, piece.first);
          return triangles + piece.count / 3;
        }, sum);
      }, 0);
    },
  };
}
