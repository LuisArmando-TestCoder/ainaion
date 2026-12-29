/** @central Fills the fog in front of a view's lens, once per view, before its sky is drawn. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FOG } from './shaders/fog-look.ts';
import { fogWgsl } from './shaders/fog.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { computePipeline, shaderOf } from './late-pipeline.ts';
import { createValleyLids } from './valley-mist.ts';

export interface FogPass {
  readonly volume: GPUTextureView;
  readonly fill: (pass: GPUComputePassEncoder) => void;
}

const FOG_FORMAT: GPUTextureFormat = 'rgba16float';
const COLUMNS_PER_GROUP = 8;

export function createFogPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): FogPass {
  const volume = device.createTexture({ label: 'fog', size: [FOG.across, FOG.high, FOG.slices], dimension: '3d', format: FOG_FORMAT, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const layout = device.createBindGroupLayout({ label: 'fog', entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: 'write-only', format: FOG_FORMAT, viewDimension: '3d' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: 'float', viewDimension: '2d-array' } }] });
  const pipeline = computePipeline(device, {
    label: 'fog',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    compute: { module: shaderOf(device, { label: 'fog', code: fogWgsl(plan) }), entryPoint: 'fillColumns' },
  });
  const lids = createValleyLids(device, plan);
  const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: volume }, { binding: 1, resource: lids.view }] });
  return {
    volume,
    fill: (pass) => {
      lids.bakeOnce(pass);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.dispatchWorkgroups(Math.ceil(FOG.across / COLUMNS_PER_GROUP), Math.ceil(FOG.high / COLUMNS_PER_GROUP));
    },
  };
}
