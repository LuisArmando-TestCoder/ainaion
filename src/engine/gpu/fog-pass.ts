/** @central Fills the fog in front of a view's lens, once per view, before its sky is drawn. */
import { FOG } from './shaders/fog-look.ts';
import { fogWgsl } from './shaders/fog.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface FogPass {
  readonly volume: GPUTextureView;
  readonly fill: (encoder: GPUCommandEncoder) => void;
}

const FOG_FORMAT: GPUTextureFormat = 'rgba16float';
const COLUMNS_PER_GROUP = 8;

export function createFogPass(device: GPUDevice, world: WorldResources, seed: number): FogPass {
  const volume = device.createTexture({ label: 'fog', size: [FOG.across, FOG.high, FOG.slices], dimension: '3d', format: FOG_FORMAT, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const layout = device.createBindGroupLayout({ label: 'fog', entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: 'write-only', format: FOG_FORMAT, viewDimension: '3d' } }] });
  const pipeline = device.createComputePipeline({
    label: 'fog',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    compute: { module: device.createShaderModule({ label: 'fog', code: fogWgsl(seed) }), entryPoint: 'fillColumns' },
  });
  const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: volume }] });
  return {
    volume,
    fill: (encoder) => {
      const pass = encoder.beginComputePass({ label: 'fog' });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.dispatchWorkgroups(Math.ceil(FOG.across / COLUMNS_PER_GROUP), Math.ceil(FOG.high / COLUMNS_PER_GROUP));
      pass.end();
    },
  };
}
