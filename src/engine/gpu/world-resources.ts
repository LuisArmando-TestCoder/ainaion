import type { Planet } from '../world/planet.ts';
import type { AtmosphereLuts } from './atmosphere-luts.ts';
import type { SandPass } from './sand-pass.ts';
import type { WindTexture } from './wind-texture.ts';
import { bakeTerrainHeights } from './height-bake.ts';
import { bakeSurface } from './surface-bake.ts';
import { RIPPLE_SLOTS } from './shaders/composite.wgsl.ts';

export interface WorldResources {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly frame: GPUBuffer;
  readonly ripples: GPUBuffer;
}

export function createWorldResources(device: GPUDevice, planet: Planet, frameBytes: number, luts: AtmosphereLuts, sand: SandPass, wind: WindTexture): WorldResources {
  const frame = device.createBuffer({ label: 'frame', size: frameBytes, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const heights = bakeTerrainHeights(device, planet.seed);
  const surface = bakeSurface(device, planet.seed, heights);
  const ripples = device.createBuffer({ label: 'ripples', size: RIPPLE_SLOTS * 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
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
      { binding: 8, visibility, texture: { sampleType: 'unfilterable-float' } },
    ],
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: frame } },
      { binding: 1, resource: { buffer: heights } },
      { binding: 2, resource: { buffer: surface } },
      { binding: 3, resource: sand.bed },
      { binding: 4, resource: luts.transmittance.createView() },
      { binding: 5, resource: luts.multiScattering.createView() },
      { binding: 6, resource: luts.sampler },
      { binding: 7, resource: sand.sampler },
      { binding: 8, resource: wind.view },
    ],
  });
  return { layout, group, frame, ripples };
}
