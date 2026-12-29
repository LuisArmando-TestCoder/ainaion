/** @central Makes the two pictures that cover every ship, its plates and its machinery, once, together with all their smaller copies, and hands it to the passes that draw ships. */
import { computePipeline, shaderOf } from './late-pipeline.ts';
import { SKIN_BAKE_WGSL, SKIN_PICTURE, SKIN_SHRINK_WGSL } from './shaders/ship-skin.wgsl.ts';

export interface ShipSkin {
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  readonly entries: readonly GPUBindGroupEntry[];
  readonly bakeOnce: (encoder: GPUCommandEncoder) => void;
}

const FIRST_BINDING = 2;

export function createShipSkin(device: GPUDevice): ShipSkin {
  const label = 'ship skin';
  const { texels, workgroup, pictures } = SKIN_PICTURE;
  const copies = Math.log2(texels) + 1;
  const texture = device.createTexture({ label, size: [texels, texels, pictures], format: 'rgba8unorm', mipLevelCount: copies, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const program = (name: string, code: string) => computePipeline(device, { label: name, layout: 'auto', compute: { module: shaderOf(device, { label: name, code }), entryPoint: 'main' } });
  const [bake, shrink] = [program(label, SKIN_BAKE_WGSL), program('ship skin copies', SKIN_SHRINK_WGSL)];
  const sampler = device.createSampler({ label, addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 4 });
  const copy = (baseMipLevel: number): GPUTextureView => texture.createView({ dimension: '2d-array', baseMipLevel, mipLevelCount: 1 });
  let isBaked = false;
  return {
    layout: [
      { binding: FIRST_BINDING, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d-array' } },
      { binding: FIRST_BINDING + 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
    ],
    entries: [
      { binding: FIRST_BINDING, resource: texture.createView({ dimension: '2d-array' }) },
      { binding: FIRST_BINDING + 1, resource: sampler },
    ],
    bakeOnce: (encoder) => {
      if (isBaked) return;
      isBaked = true;
      const pass = encoder.beginComputePass({ label });
      for (let level = 0; level < copies; level++) {
        const pipeline = (level === 0 ? bake : shrink).now;
        const views = level === 0 ? [copy(0)] : [copy(level - 1), copy(level)];
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, device.createBindGroup({ label, layout: pipeline.getBindGroupLayout(0), entries: views.map((resource, binding) => ({ binding, resource })) }));
        const across = Math.ceil((texels >> level) / workgroup);
        pass.dispatchWorkgroups(across, across, pictures);
      }
      pass.end();
    },
  };
}
