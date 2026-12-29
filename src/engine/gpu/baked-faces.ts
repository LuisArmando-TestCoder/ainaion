/** @central Bakes repeating faces once, with all their smaller copies, before the first thing that wears them is drawn: the worked stone of the bridges, the wood, cloth and metal of a chalet, and the parts a palace repeats. A face that has a paint of its own brings `coats`, a second picture with its colour and its bare metal. What the faces are comes from who asks (`Faces`). */
import { computePipeline, type Late, shaderOf } from './late-pipeline.ts';
import { SKIN_SHRINK_WGSL } from './shaders/ship-skin.wgsl.ts';
import { BAKED_FACE } from './shaders/baked-faces.wgsl.ts';
import { STONE_BAKE_WGSL, STONE_LAYERS, STONE_LEAN_WGSL } from './shaders/stone-bake.wgsl.ts';

export interface Faces {
  readonly label: string;
  readonly layers: number;
  readonly heights: string;
  readonly leans: string;
  readonly coats?: string;
  readonly texels?: number;
}

export interface BakedFaces {
  readonly view: GPUTextureView;
  readonly coats: GPUTextureView | undefined;
  readonly sampler: GPUSampler;
  readonly bake: () => void;
}

export const STONE_FACES: Faces = { label: 'stone faces', layers: STONE_LAYERS.length, heights: STONE_BAKE_WGSL, leans: STONE_LEAN_WGSL };

export function createBakedFaces(device: GPUDevice, { label, layers, heights, leans, coats, texels = BAKED_FACE.texels }: Faces): BakedFaces {
  const { workgroup } = BAKED_FACE;
  const copies = Math.log2(texels) + 1;
  const picture = (name: string): GPUTexture => device.createTexture({ label: name, size: [texels, texels, layers], format: 'rgba8unorm', mipLevelCount: copies, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const worked = device.createTexture({ label: `worked ${label}`, size: [texels, texels, layers], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const program = (name: string, code: string) => computePipeline(device, { label: name, layout: 'auto', compute: { module: shaderOf(device, { label: name, code }), entryPoint: 'main' } });
  const [texture, coat] = [picture(label), coats === undefined ? undefined : picture(`${label}, coats`)];
  const paint = coats === undefined ? undefined : program(`${label}, coats`, coats);
  const [work, lean, shrink] = [program(`worked ${label}`, heights), program(label, leans), program(`${label}, smaller`, SKIN_SHRINK_WGSL)];
  const copy = (of: GPUTexture, baseMipLevel: number): GPUTextureView => of.createView({ dimension: '2d-array', baseMipLevel, mipLevelCount: 1 });
  let isBaked = false;
  return {
    view: texture.createView({ dimension: '2d-array' }),
    coats: coat?.createView({ dimension: '2d-array' }),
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
      run(lean, [rough, copy(texture, 0)], 0);
      if (paint && coat) run(paint, [copy(coat, 0)], 0);
      for (const made of coat ? [texture, coat] : [texture]) for (let level = 1; level < copies; level++) run(shrink, [copy(made, level - 1), copy(made, level)], level);
      pass.end();
      device.queue.submit([encoder.finish()]);
      worked.destroy();
    },
  };
}
