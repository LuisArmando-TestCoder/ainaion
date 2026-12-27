/** @central Draws what floats toward Jupiter over the plateau: one body for each kind, set down once for each of its rows. A round that lies outside the view is left out, and from deep in the rift only the great ones are drawn. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import { FLOATING_VERTEX_BYTES, growFloating } from '../mesh/roots/floating-bodies.ts';
import { FLOATING_KINDS, FLOATING_ROW_FLOATS, type FloatingKind, type FloatingRun, setAfloat } from '../world/roots/floating.ts';
import { GORGE } from '../world/roots/gorge.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { FLOATING_WGSL, HALO_WGSL } from './shaders/floating.wgsl.ts';

export const FLOATING_SEEN = { sunk: 40, small: 420, beetle: 190 } as const;

export interface FloatingDrawer {
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
  readonly drawHalos: (pass: GPURenderPassEncoder) => void;
}

const LARGE: ReadonlySet<FloatingKind> = new Set(['manta', 'islet', 'rock', 'hammerhead']);

export function createFloatingDrawer(device: GPUDevice, layout: GPUBindGroupLayout, screen: GPUBindGroupLayout, space: RootSpace): FloatingDrawer {
  const label = 'floating';
  const module = device.createShaderModule({ label, code: FLOATING_WGSL });
  const rowsAt = { arrayStride: FLOATING_ROW_FLOATS * 4, stepMode: 'instance', attributes: [4, 5, 6, 7].map((shaderLocation, index) => ({ shaderLocation, offset: index * 16, format: 'float32x4' as const })) } as const;
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: {
      module,
      entryPoint: 'floaterVertex',
      buffers: [
        { arrayStride: FLOATING_VERTEX_BYTES, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'unorm8x4' }, { shaderLocation: 3, offset: 20, format: 'unorm8x4' }] },
        rowsAt,
      ],
    },
    fragment: { module, entryPoint: 'floaterFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const haloModule = device.createShaderModule({ label: 'halos', code: HALO_WGSL });
  const halos = renderPipeline(device, {
    label: 'halos',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, screen] }),
    vertex: { module: haloModule, entryPoint: 'haloVertex', buffers: [rowsAt] },
    fragment: { module: haloModule, entryPoint: 'haloFragment', targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] },
    primitive: { topology: 'triangle-list' },
  });
  const filled = (bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const bodies = new Map(FLOATING_KINDS.map((kind) => {
    const { vertices, triangles } = growFloating(kind);
    return [kind, { vertices: filled(vertices, GPUBufferUsage.VERTEX), triangles: filled(triangles, GPUBufferUsage.INDEX), count: triangles.length }];
  }));
  const { rows, runs } = setAfloat();
  const afloat = filled(rows, GPUBufferUsage.VERTEX);
  const seenTo = (kind: FloatingKind): number => (LARGE.has(kind) ? Infinity : kind === 'beetle' ? FLOATING_SEEN.beetle : FLOATING_SEEN.small);
  let shining: readonly FloatingRun[] = [];
  return {
    drawHalos: (pass) => {
      if (!shining.length) return;
      pass.setPipeline(halos.now);
      pass.setVertexBuffer(0, afloat);
      for (const { first, count } of shining) pass.draw(12, count, 0, first);
    },
    draw: (pass, eye, planes) => {
      const isBelow = eye[1] < GORGE.rim - FLOATING_SEEN.sunk;
      const wanted = runs.filter(({ kind, centre, radius, isSeenFromBelow }) => (!isBelow || isSeenFromBelow) && distanceBetween(centre, eye) - radius < seenTo(kind) && sphereTouches(planes, space.worldOf(centre), radius));
      shining = wanted.filter(({ kind }) => kind !== 'rock' && kind !== 'islet');
      if (!wanted.length) return 0;
      let triangles = 0;
      pass.setPipeline(pipeline.now);
      pass.setVertexBuffer(1, afloat);
      for (const { kind, first, count } of wanted) {
        const body = bodies.get(kind)!;
        pass.setVertexBuffer(0, body.vertices);
        pass.setIndexBuffer(body.triangles, 'uint32');
        pass.drawIndexed(body.count, count, 0, 0, first);
        triangles += (body.count / 3) * count;
      }
      return triangles;
    },
  };
}
