/** @central Draws the grass that grows on from the land of roots into the first cave, with the blades and the paint of the land itself, lit by what daylight comes in at the mouth and by the glowing moss. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { type CaveMeadow, CAVE_MEADOW } from '../mesh/cave/cave-meadow.ts';
import type { CaveSpace } from '../world/cave/cave-space.ts';
import { CAVE_SPACE } from '../world/cave/cave-space.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { ROOTS_FRAME, ROOTS_GRASS_WGSL, ROOTS_LOOK } from './shaders/roots.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface CaveMeadowPass {
  readonly fill: (meadow: CaveMeadow) => void;
  readonly look: (eye: Vec3, being: Vec3, day: number) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Vec3, isShown: (centre: Vec3, radius: number, within: number) => boolean) => number;
}

export function createCaveMeadowPass(device: GPUDevice, world: WorldResources, space: Pick<CaveSpace, 'up' | 'across' | 'inward'>): CaveMeadowPass {
  const label = 'cave meadow';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const frame = device.createBuffer({ label, size: ROOTS_FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const data = new Float32Array(ROOTS_FRAME.floats);
  const put = (name: string, values: readonly number[]): void => data.set(values, ROOTS_FRAME.offsets[name]);
  put('up', [...space.up, CAVE_SPACE.radius]);
  put('inward', [...space.inward, CAVE_MEADOW.shades]);
  const ownLayout = device.createBindGroupLayout({ label, entries: [...[0, 1].map((binding) => ({ binding, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' as const } })), { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' as const } }] });
  const tuftLayout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } }] });
  const own = device.createBindGroup({ label, layout: ownLayout, entries: [{ binding: 0, resource: { buffer: world.frame } }, { binding: 1, resource: { buffer: frame } }, { binding: 5, resource: world.wind }] });
  const module = device.createShaderModule({ label, code: ROOTS_GRASS_WGSL });
  const grass = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, tuftLayout] }),
    vertex: { module, entryPoint: 'grassVertex' },
    fragment: { module, entryPoint: 'grassFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  let shown: { readonly tufts: GPUBindGroup; readonly beds: CaveMeadow['beds'] } | undefined;
  return {
    fill: ({ tufts, beds }) => {
      const buffer = device.createBuffer({ label, size: tufts.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(buffer, 0, tufts);
      shown = { tufts: device.createBindGroup({ label, layout: tuftLayout, entries: [{ binding: 0, resource: { buffer } }] }), beds };
    },
    look: (eye, being, day) => {
      put('across', [...space.across, day]);
      put('eye', [...eye, 0]);
      put('being', [...being, 0]);
      device.queue.writeBuffer(frame, 0, data);
    },
    draw: (pass, eye, isShown) => {
      if (!shown) return 0;
      const { blades, seen, whole } = ROOTS_LOOK.grass;
      pass.setPipeline(grass.now);
      pass.setBindGroup(0, own);
      pass.setBindGroup(1, shown.tufts);
      let triangles = 0;
      for (const { centre, radius, first, tufts } of shown.beds) {
        if (!isShown(centre, radius, seen)) continue;
        const kept = Math.ceil(tufts * Math.min(1, (whole / Math.max(distanceBetween(centre, eye) - radius, 0.1) + 0.06) * 1.35));
        pass.draw(blades * 6, kept, 0, first);
        triangles += blades * 2 * kept;
      }
      return triangles;
    },
  };
}
