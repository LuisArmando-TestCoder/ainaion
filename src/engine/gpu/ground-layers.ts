/** @central Hands the baked blocks of ground-layers.wgsl.ts to every pass that draws loose ground, as one group that all of them share. */
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { GROUND_LAYERS_AT } from './shaders/ground-layers.wgsl.ts';

export interface GroundLayers {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
}

export function createGroundLayers(device: GPUDevice, { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>): GroundLayers {
  const label = 'ground layers';
  const at = GROUND_LAYERS_AT;
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: at.grit, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: at.lumps, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: at.sampler, visibility, sampler: { type: 'filtering' } },
    ],
  });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: at.grit, resource: grit.createView() }, { binding: at.lumps, resource: lumps.createView() }, { binding: at.sampler, resource: gritSampler(device) }] });
  return { layout, group };
}
