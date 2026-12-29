/** @central Bakes repeating faces once, with all their smaller copies, before the first thing that wears them is drawn: the worked stone of the bridges, and the wood, cloth and metal of a chalet. What the faces are comes from who asks (`Faces`). */
import { computePipeline, type Late, shaderOf } from './late-pipeline.ts';
import { SKIN_SHRINK_WGSL } from './shaders/ship-skin.wgsl.ts';
import { BAKED_FACE } from './shaders/baked-faces.wgsl.ts';
import { STONE_BAKE_WGSL, STONE_LAYERS, STONE_LEAN_WGSL } from './shaders/stone-bake.wgsl.ts';

export interface Faces {
  readonly label: string;
  readonly layers: number;
  readonly heights: string;
  readonly leans: string;
}

export interface BakedFaces {
  readonly view: GPUTextureView;
  readonly sampler: GPUSampler;
  readonly bake: () => void;
}

export const STONE_FACES: Faces = { label: 'stone faces', layers: STONE_LAYERS.length, heights: STONE_BAKE_WGSL, leans: STONE_LEAN_WGSL };

export function createBakedFaces(device: GPUDevice, { label, layers, heights, leans }: Faces): BakedFaces {
  const { texels, workgroup } = BAKED_FACE;
  const copies = Math.log2(texels) + 1;
  const texture = device.createTexture({ label, size: [texels, texels, layers], format: 'rgba8unorm', mipLevelCount: copies, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const worked = device.createTexture({ label: `worked ${label}`, size: [texels, texels, layers], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const program = (name: string, code: string) => computePipeline(device, { label: name, layout: 'auto', compute: { module: shaderOf(device, { label: name, code }), entryPoint: 'main' } });
  const [work, lean, shrink] = [program(`worked ${label}`, heights), program(label, leans), program(`${label}, smaller`, SKIN_SHRINK_WGSL)];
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
        pass.dispatchWorkgroups(across, across, layers);
      };
      const rough = worked.createView({ dimension: '2d-array' });
      run(work, [rough], 0);
      run(lean, [rough, copy(0)], 0);
      for (let level = 1; level < copies; level++) run(shrink, [copy(level - 1), copy(level)], level);
      pass.end();
      device.queue.submit([encoder.finish()]);
      worked.destroy();
    },
  };
}
