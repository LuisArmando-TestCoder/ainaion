import { RIPPLES_AT } from './ripple-binding.ts';
import type { GroundMap } from '../world/ground-map.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { AtmosphereLuts } from './atmosphere-luts.ts';
import type { PassingShadeMaps } from './passing-shade.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { SandPass } from './sand-pass.ts';
import type { WindTexture } from './wind-texture.ts';
import { SHADE_VOLUME } from '../mesh/sanctuary/model.ts';
import { CASTER_FLOATS } from './casters.ts';
import { CASTERS } from './shaders/casters.wgsl.ts';
import { riverRows, trailRows } from './line-rows.ts';
import { LINE_ROWS } from '../world/rivers/line-index.ts';
import { createGroundStore, type GroundStore } from './ground-bake.ts';
import { GIANT_PRINT_FLOATS } from '../world/giant-print.ts';
import { RIPPLE_SLOTS } from '../world/ripple-params.ts';
import { DUG_WINDOW_CELLS } from '../world/dug-volume.ts';

export interface WorldResources {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly castingGroup: GPUBindGroup;
  readonly showSandBed: (bed: number) => void;
  readonly frame: GPUBuffer;
  readonly wind: GPUTextureView;
  readonly ripples: GPUBuffer;
  readonly dug: GPUTexture;
  readonly casters: GPUBuffer;
  readonly giantPrints: GPUBuffer;
  readonly shade: GPUTexture;
  readonly ground: Pick<GroundStore, 'attend' | 'pieces'>;
  readonly onto: (plan: PlanetPlan, texels: GroundMap['texels']) => WorldResources;
}

function groundPicture(device: GPUDevice, texels: GroundMap['texels']): GPUBuffer {
  const picture = device.createBuffer({ label: 'ground map', size: texels.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(picture, 0, texels);
  return picture;
}

export function createWorldResources(device: GPUDevice, planet: PlanetPlan, frameBytes: number, luts: AtmosphereLuts, sands: readonly SandPass[], wind: WindTexture, treeShade: TreeShadeMap, passing: PassingShadeMaps, texels: GroundMap['texels']): WorldResources {
  const frame = device.createBuffer({ label: 'frame', size: frameBytes, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const ripples = device.createBuffer({ label: 'ripples', size: RIPPLE_SLOTS * 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const dug = device.createTexture({ label: 'dug volume', size: [DUG_WINDOW_CELLS, DUG_WINDOW_CELLS, DUG_WINDOW_CELLS], dimension: '3d', format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const casters = device.createBuffer({ label: 'shadow casters', size: CASTER_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const giantPrints = device.createBuffer({ label: 'giant prints', size: GIANT_PRINT_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const shade = device.createTexture({ label: 'sanctuary shade', size: [SHADE_VOLUME.across, SHADE_VOLUME.high, SHADE_VOLUME.across * CASTERS.sanctuaries], dimension: '3d', format: 'rg8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE;
  const layout = device.createBindGroupLayout({
    label: 'world',
    entries: [
      { binding: 0, visibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility, texture: { sampleType: 'float' } },
      { binding: 4, visibility, texture: { sampleType: 'float' } },
      { binding: 5, visibility, texture: { sampleType: 'float' } },
      { binding: 6, visibility, sampler: { type: 'filtering' } },
      { binding: 7, visibility, sampler: { type: 'filtering' } },
      { binding: 8, visibility: GPUShaderStage.VERTEX | GPUShaderStage.COMPUTE, texture: { sampleType: 'unfilterable-float' } },
      { binding: 9, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 10, visibility, buffer: { type: 'uniform' } },
      { binding: 11, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 12, visibility, buffer: { type: 'uniform' } },
      { binding: 13, visibility, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
      { binding: 14, visibility, sampler: { type: 'comparison' } },
      { binding: 15, visibility, buffer: { type: 'uniform' } },
      { binding: 16, visibility, texture: { sampleType: 'depth' } },
      { binding: 17, visibility, texture: { sampleType: 'float' } },
      { binding: 18, visibility, buffer: { type: 'read-only-storage' } },
      { binding: RIPPLES_AT, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      ...Object.values(LINE_ROWS).map((binding): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } })),
    ],
  });
  const standingOn = (plan: PlanetPlan, texels: GroundMap['texels']): WorldResources => {
    const ground = createGroundStore(device, plan);
    const map = groundPicture(device, texels);
    const lines = [riverRows(device, plan), trailRows(device, plan)];
    const groupWith = (sand: SandPass, meadow: GPUTextureView): GPUBindGroup => device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: frame } },
        { binding: 1, resource: { buffer: ground.heights } },
        { binding: 2, resource: { buffer: ground.surface } },
        { binding: 3, resource: sand.bed },
        { binding: 4, resource: luts.transmittance.createView() },
        { binding: 5, resource: luts.multiScattering.createView() },
        { binding: 6, resource: luts.sampler },
        { binding: 7, resource: sand.sampler },
        { binding: 8, resource: wind.view },
        { binding: 9, resource: dug.createView() },
        { binding: 10, resource: { buffer: casters } },
        { binding: 11, resource: shade.createView() },
        { binding: 12, resource: { buffer: treeShade.lens } },
        { binding: 13, resource: treeShade.view },
        { binding: 14, resource: treeShade.sampler },
        { binding: 15, resource: { buffer: giantPrints } },
        { binding: 16, resource: meadow },
        { binding: 17, resource: passing.clouds },
        { binding: 18, resource: { buffer: map } },
        { binding: RIPPLES_AT, resource: { buffer: ripples } },
        ...lines,
      ],
    });
    const groups = sands.map((sand) => groupWith(sand, passing.meadow));
    const castingGroups = sands.map((sand) => groupWith(sand, passing.blankMeadow));
    let shown = 0;
    return {
      layout,
      get group() {
        return groups[shown]!;
      },
      get castingGroup() {
        return castingGroups[shown]!;
      },
      showSandBed: (bed) => {
        shown = bed;
      },
      frame,
      wind: wind.view,
      ripples,
      dug,
      casters,
      giantPrints,
      shade,
      ground,
      onto: standingOn,
    };
  };
  return standingOn(planet, texels);
}
