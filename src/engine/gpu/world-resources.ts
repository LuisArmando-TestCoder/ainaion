import type { Planet } from '../world/planet.ts';
import type { AtmosphereLuts } from './atmosphere-luts.ts';
import { bakeTerrainHeights } from './height-bake.ts';
import { bakeSurface } from './surface-bake.ts';
import { RIPPLE_SLOTS } from './shaders/composite.wgsl.ts';
import { FOOTPRINT_SLOTS } from './shaders/terrain.wgsl.ts';

export interface WorldResources {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly frame: GPUBuffer;
  readonly footprints: GPUBuffer;
  readonly ripples: GPUBuffer;
}

export function createWorldResources(device: GPUDevice, planet: Planet, frameBytes: number, luts: AtmosphereLuts): WorldResources {
  const frame = device.createBuffer({ label: 'frame', size: frameBytes, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const heights = bakeTerrainHeights(device, planet.seed);
  const surface = bakeSurface(device, planet.seed, heights);
  const footprints = device.createBuffer({ label: 'footprints', size: FOOTPRINT_SLOTS * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const ripples = device.createBuffer({ label: 'ripples', size: RIPPLE_SLOTS * 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE;
  const layout = device.createBindGroupLayout({
    label: 'world',
    entries: [
      { binding: 0, visibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility, buffer: { type: 'uniform' } },
      { binding: 4, visibility, texture: { sampleType: 'float' } },
      { binding: 5, visibility, texture: { sampleType: 'float' } },
      { binding: 6, visibility, sampler: { type: 'filtering' } },
    ],
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: frame } },
      { binding: 1, resource: { buffer: heights } },
      { binding: 2, resource: { buffer: surface } },
      { binding: 3, resource: { buffer: footprints } },
      { binding: 4, resource: luts.transmittance.createView() },
      { binding: 5, resource: luts.multiScattering.createView() },
      { binding: 6, resource: luts.sampler },
    ],
  });
  return { layout, group, frame, footprints, ripples };
}
