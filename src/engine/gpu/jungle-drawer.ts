/** @central Draws the jungle of the planetoid, square by square: the full body of a plant close by, a sparer one far off, and nothing for the squares behind the eyes or past where the kind is seen. From deep in the rift only the trees along its lip are drawn. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import { growJunglePlant, JUNGLE_VERTEX_FLOATS } from '../mesh/roots/jungle-plants.ts';
import { type Jungle, JUNGLE_ROW_FLOATS } from '../mesh/roots/jungle-sown.ts';
import { GORGE } from '../world/roots/gorge.ts';
import { JUNGLE, JUNGLE_KINDS, type JungleKind } from '../world/roots/jungle.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { JUNGLE_WGSL } from './shaders/jungle.wgsl.ts';

export const JUNGLE_SEEN = { whole: { giant: 50, small: 22 }, sunk: 40, fromBelow: 230 } as const;

interface Body {
  readonly vertices: GPUBuffer;
  readonly triangles: GPUBuffer;
  readonly count: number;
}

export interface JungleDrawer {
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
}

export function createJunglePipeline(device: GPUDevice, layout: GPUBindGroupLayout): { readonly now: GPURenderPipeline } {
  const module = device.createShaderModule({ label: 'jungle', code: JUNGLE_WGSL });
  return renderPipeline(device, {
    label: 'jungle',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: {
      module,
      entryPoint: 'plantVertex',
      buffers: [
        { arrayStride: JUNGLE_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'snorm8x4' }, { shaderLocation: 3, offset: 28, format: 'unorm8x4' }] },
        { arrayStride: JUNGLE_ROW_FLOATS * 4, stepMode: 'instance', attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x4' }, { shaderLocation: 5, offset: 16, format: 'float32x4' }, { shaderLocation: 6, offset: 32, format: 'float32x4' }] },
      ],
    },
    fragment: { module, entryPoint: 'plantFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
}

export function createJungleDrawer(device: GPUDevice, pipeline: { readonly now: GPURenderPipeline }, space: RootSpace, { rows, runs }: Jungle): JungleDrawer {
  const filled = (bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label: 'jungle', size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const grown = (kind: JungleKind, isNear: boolean): Body => {
    const { vertices, triangles } = growJunglePlant(kind, isNear);
    return { vertices: filled(vertices, GPUBufferUsage.VERTEX), triangles: filled(triangles, GPUBufferUsage.INDEX), count: triangles.length };
  };
  const bodies = new Map(JUNGLE_KINDS.map((kind) => [kind, { near: grown(kind, true), far: grown(kind, false) }]));
  const sown = filled(rows, GPUBufferUsage.VERTEX);
  return {
    draw: (pass, eye, planes) => {
      const { whole, sunk, fromBelow } = JUNGLE_SEEN;
      const farthest = eye[1] < GORGE.rim - sunk ? fromBelow : Infinity;
      const wanted = runs
        .map((run) => ({ run, metres: distanceBetween(run.centre, eye) - run.radius }))
        .filter(({ run: { kind, centre, radius }, metres }) => metres < Math.min(farthest, JUNGLE[kind].seen) && sphereTouches(planes, space.worldOf(centre), radius))
        .sort((a, b) => a.metres - b.metres);
      if (!wanted.length) return 0;
      let triangles = 0;
      pass.setPipeline(pipeline.now);
      pass.setVertexBuffer(1, sown);
      for (const { run: { kind, first, count }, metres } of wanted) {
        const isWhole = metres < (JUNGLE[kind].trunk === undefined ? whole.small : whole.giant);
        const body = bodies.get(kind)![isWhole ? 'near' : 'far'];
        pass.setVertexBuffer(0, body.vertices);
        pass.setIndexBuffer(body.triangles, 'uint32');
        pass.drawIndexed(body.count, count, 0, 0, first);
        triangles += (body.count / 3) * count;
      }
      return triangles;
    },
  };
}
