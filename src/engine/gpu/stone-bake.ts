/** @central Bakes the faces of worked stone once, with all their smaller copies, before the first bridge of stone is drawn. */
import { computePipeline, type Late, shaderOf } from './late-pipeline.ts';
import { SKIN_SHRINK_WGSL } from './shaders/ship-skin.wgsl.ts';
import { STONE_BAKE_WGSL, STONE_LAYERS, STONE_LEAN_WGSL, STONE_PICTURE } from './shaders/stone-bake.wgsl.ts';

export interface StoneFaces {
  readonly view: GPUTextureView;
  readonly sampler: GPUSampler;
  readonly bake: () => void;
}

export function createStoneFaces(device: GPUDevice): StoneFaces {
  const label = 'stone faces';
  const { texels, workgroup } = STONE_PICTURE;
  const copies = Math.log2(texels) + 1;
  const texture = device.createTexture({ label, size: [texels, texels, STONE_LAYERS.length], format: 'rgba8unorm', mipLevelCount: copies, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const hewn = device.createTexture({ label: 'hewn stone', size: [texels, texels, STONE_LAYERS.length], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const program = (name: string, code: string) => computePipeline(device, { label: name, layout: 'auto', compute: { module: shaderOf(device, { label: name, code }), entryPoint: 'main' } });
  const [hew, lean, shrink] = [program('hewn stone', STONE_BAKE_WGSL), program(label, STONE_LEAN_WGSL), program('stone face copies', SKIN_SHRINK_WGSL)];
  const copy = (baseMipLevel: number): GPUTextureView => texture.createView({ dimension: '2d-array', baseMipLevel, mipLevelCount: 1 });
  let isBaked = false;
  return {
    view: texture.createView({ dimension: '2d-array' }),
    sampler: device.createSampler({ label, addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 }),
    bake: () => {
      if (isBaked) return;
      isBaked = true;
      const encoder = device.createCommandEncoder({ label });
      const pass = encoder.beginComputePass({ label });
      const run = ({ now }: Late<GPUComputePipeline>, views: readonly GPUTextureView[], level: number): void => {
        pass.setPipeline(now);
        pass.setBindGroup(0, device.createBindGroup({ label, layout: now.getBindGroupLayout(0), entries: views.map((resource, binding) => ({ binding, resource })) }));
        const across = Math.ceil((texels >> level) / workgroup);
        pass.dispatchWorkgroups(across, across, STONE_LAYERS.length);
      };
      const rough = hewn.createView({ dimension: '2d-array' });
      run(hew, [rough], 0);
      run(lean, [rough, copy(0)], 0);
      for (let level = 1; level < copies; level++) run(shrink, [copy(level - 1), copy(level)], level);
      pass.end();
      device.queue.submit([encoder.finish()]);
      hewn.destroy();
    },
  };
}
