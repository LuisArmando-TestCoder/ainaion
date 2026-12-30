/** @central Draws what grows and shines in the far caves: the tree of light with its crystals and lotuses as one body among the solids, and over the mist the small lights, dots first and butterflies after, and in the rift the lamps by its ways. Eyes that the rock parts from the halls cost nothing. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import type { FarGarden } from '../mesh/roots/far-garden.ts';
import { JUNGLE_VERTEX_FLOATS } from '../mesh/roots/plant-body.ts';
import { farShareAt } from '../world/roots/far-zone.ts';
import { seesFarHalls } from '../world/roots/far-sight.ts';
import { type FarSparks, SPARK_FLOATS } from '../world/roots/far-sparks.ts';
import { LIGHT_TREE } from '../world/roots/light-tree.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { inRift } from '../world/roots/rift-haze.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { animalMotions, motionLayout } from './motions.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { FAR_GARDEN_WGSL } from './shaders/far-garden.wgsl.ts';
import { BUTTERFLY_CORNERS, FAR_SPARKS_WGSL, SPARK_CORNERS } from './shaders/far-sparks.wgsl.ts';

export const FAR_GARDEN_SEEN = { within: 250 } as const;

export interface FarGardenDrawer {
  readonly fill: (garden: FarGarden, sparks: FarSparks) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
  readonly drawSparks: (pass: GPURenderPassEncoder, eye: Spot) => void;
}

export function createFarGardenDrawer(device: GPUDevice, own: GPUBindGroupLayout, screen: GPUBindGroupLayout, space: RootSpace): FarGardenDrawer {
  const label = 'far garden';
  const module = shaderOf(device, { label, code: FAR_GARDEN_WGSL });
  const garden = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own] }),
    vertex: { module, entryPoint: 'gardenVertex', buffers: [{ arrayStride: JUNGLE_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'snorm8x4' }, { shaderLocation: 3, offset: 28, format: 'unorm8x4' }] }] },
    fragment: { module, entryPoint: 'gardenFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const motions = animalMotions(device, 'shown');
  const sparkModule = shaderOf(device, { label: 'far sparks', code: FAR_SPARKS_WGSL });
  const [dots, butterflies] = ['dotVertex', 'butterflyVertex'].map((entryPoint) => renderPipeline(device, {
    label: `far sparks ${entryPoint}`,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own, screen, ...(entryPoint === 'butterflyVertex' ? [motionLayout(device)] : [])] }),
    vertex: { module: sparkModule, entryPoint, buffers: [{ arrayStride: SPARK_FLOATS * 4, stepMode: 'instance', attributes: [0, 1].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })) }] },
    fragment: { module: sparkModule, entryPoint: 'sparkFragment', targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] },
    primitive: { topology: 'triangle-list' },
  })) as [ReturnType<typeof renderPipeline>, ReturnType<typeof renderPipeline>];
  const filled = (bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  let shown: { readonly middle: Spot; readonly reach: number; readonly vertices: GPUBuffer; readonly triangles: GPUBuffer; readonly count: number; readonly rows: GPUBuffer; readonly sown: FarSparks } | undefined;
  return {
    fill: ({ body: { vertices, triangles }, ball: { height, reach } }, sown) => {
      shown = { middle: [LIGHT_TREE.at[0], LIGHT_TREE.foot + height, LIGHT_TREE.at[1]], reach, vertices: filled(vertices, GPUBufferUsage.VERTEX), triangles: filled(triangles, GPUBufferUsage.INDEX), count: triangles.length, rows: filled(sown.rows, GPUBufferUsage.VERTEX), sown };
    },
    draw: (pass, eye, planes) => {
      if (!shown || !seesFarHalls(eye) || distanceBetween(shown.middle, eye) > FAR_GARDEN_SEEN.within + shown.reach || !sphereTouches(planes, space.worldOf(shown.middle), shown.reach)) return 0;
      pass.setPipeline(garden.now);
      pass.setVertexBuffer(0, shown.vertices);
      pass.setIndexBuffer(shown.triangles, 'uint32');
      pass.drawIndexed(shown.count);
      return shown.count / 3;
    },
    drawSparks: (pass, eye) => {
      if (!shown) return;
      const { dots: still, butterflies: flying, lamps } = shown.sown;
      pass.setVertexBuffer(0, shown.rows);
      pass.setPipeline(dots.now);
      if (inRift(eye) > 0) pass.draw(SPARK_CORNERS, lamps, 0, still + flying);
      if (farShareAt(eye) <= 0 && !seesFarHalls(eye)) return;
      pass.draw(SPARK_CORNERS, still);
      pass.setPipeline(butterflies.now);
      pass.setBindGroup(2, motions.group);
      pass.draw(BUTTERFLY_CORNERS, flying, 0, still);
    },
  };
}
