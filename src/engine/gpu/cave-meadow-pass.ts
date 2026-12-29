/** @central Draws the grass that grows on from the land of roots into the first cave, with the blades and the paint of the land itself, lit by what daylight comes in at the mouth and by the glowing moss. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { CaveMeadow } from '../mesh/cave/cave-meadow.ts';
import type { CaveSpace } from '../world/cave/cave-space.ts';
import { CAVE_SPACE } from '../world/cave/cave-space.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { lawnDrawn, type LawnSegments } from './lawn-stages.ts';
import { createRootFlowers } from './root-flowers.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { CAVE_FLOWERS_WGSL } from './shaders/root-flower.wgsl.ts';
import { CAVE_GRASS_WGSL, ROOTS_FRAME, ROOTS_LOOK } from './shaders/roots.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface CaveMeadowPass {
  readonly fill: (meadow: CaveMeadow) => void;
  readonly look: (eye: Vec3, being: Vec3, day: number) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Vec3, isShown: (centre: Vec3, radius: number, within: number) => boolean) => number;
}

const OPEN_TO_THE_SKY = 0;

export const meadowFrame = ({ up, inward }: Pick<CaveSpace, 'up' | 'inward'>): Readonly<Record<'up' | 'inward', readonly number[]>> => ({ up: [...up, CAVE_SPACE.radius], inward: [...inward, OPEN_TO_THE_SKY] });

export function createCaveMeadowPass(device: GPUDevice, world: WorldResources, space: Pick<CaveSpace, 'up' | 'across' | 'inward'>): CaveMeadowPass {
  const label = 'cave meadow';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const frame = device.createBuffer({ label, size: ROOTS_FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const data = new Float32Array(ROOTS_FRAME.floats);
  const put = (name: string, values: readonly number[]): void => data.set(values, ROOTS_FRAME.offsets[name]);
  Object.entries(meadowFrame(space)).forEach(([name, words]) => put(name, words));
  const ownLayout = device.createBindGroupLayout({ label, entries: [...[0, 1].map((binding) => ({ binding, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' as const } })), { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' as const } }] });
  const tuftLayout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } }] });
  const own = device.createBindGroup({ label, layout: ownLayout, entries: [{ binding: 0, resource: { buffer: world.frame } }, { binding: 1, resource: { buffer: frame } }, { binding: 5, resource: world.wind }] });
  const module = shaderOf(device, { label, code: CAVE_GRASS_WGSL });
  const lawnOf = (LAWN_SEGMENTS: LawnSegments): Late<GPURenderPipeline> => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [ownLayout, tuftLayout] }),
    vertex: { module, entryPoint: 'grassVertex', constants: { LAWN_SEGMENTS } },
    fragment: { module, entryPoint: 'grassFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const grass = { 2: lawnOf(2), 3: lawnOf(3) } as const;
  const flowers = createRootFlowers(device, CAVE_FLOWERS_WGSL, [ownLayout, tuftLayout]);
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
      pass.setBindGroup(0, own);
      pass.setBindGroup(1, shown.tufts);
      let triangles = 0;
      const beds = shown.beds.filter(({ centre, radius }) => isShown(centre, radius, ROOTS_LOOK.grass.seen)).map((bed) => ({ ...bed, metres: distanceBetween(bed.centre, eye) - bed.radius }));
      for (const { first, tufts, metres } of beds) {
        const drawn = lawnDrawn(tufts, metres);
        pass.setPipeline(grass[drawn.segments].now);
        pass.draw(drawn.corners, drawn.tufts, 0, first);
        triangles += (drawn.corners * drawn.tufts) / 3;
      }
      return triangles + flowers.draw(pass, beds);
    },
  };
}
