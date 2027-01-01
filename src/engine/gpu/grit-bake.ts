/** @central Bakes the blocks that materials are made of once, with all their coarser levels: the noise of grit-noise.wgsl.ts and the lumps of lump-block.wgsl.ts. It also gives the sampler that blends between the levels. */
import { LUMP_BLOCK } from '../mappings/textures/index.ts';
import { shaderOf } from './late-pipeline.ts';
import { GRIT, GRIT_BAKE_WGSL, GRIT_LEVEL_WGSL } from './shaders/grit-noise.wgsl.ts';
import { LUMP_BAKE_WGSL } from './shaders/lump-block.wgsl.ts';

const GROUP = 4;

function bakeBlock(device: GPUDevice, label: string, code: string, { size, levels }: { readonly size: number; readonly levels: number }): GPUTexture {
  const texture = device.createTexture({ label, size: [size, size, size], dimension: '3d', format: 'rgba16float', mipLevelCount: levels, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const pipelineOf = (written: string, entryPoint: string): GPUComputePipeline => device.createComputePipeline({ label, layout: 'auto', compute: { module: shaderOf(device, { label, code: written }), entryPoint } });
  const [baking, halving] = [pipelineOf(code, 'bake'), pipelineOf(GRIT_LEVEL_WGSL, 'halve')];
  const levelOf = (baseMipLevel: number): GPUTextureView => texture.createView({ baseMipLevel, mipLevelCount: 1 });
  const encoder = device.createCommandEncoder({ label });
  for (let level = 0; level < levels; level++) {
    const pipeline = level === 0 ? baking : halving;
    const pass = encoder.beginComputePass({ label });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ label, layout: pipeline.getBindGroupLayout(0), entries: [level, level - 1].filter((which) => which >= 0).map((which, binding) => ({ binding, resource: levelOf(which) })) }));
    const groups = Math.ceil(size / 2 ** level / GROUP);
    pass.dispatchWorkgroups(groups, groups, groups);
    pass.end();
  }
  device.queue.submit([encoder.finish()]);
  return texture;
}

export const bakeGrit = (device: GPUDevice): GPUTexture => bakeBlock(device, 'grit', GRIT_BAKE_WGSL, GRIT);
export const bakeLumps = (device: GPUDevice): GPUTexture => bakeBlock(device, 'lumps', LUMP_BAKE_WGSL, LUMP_BLOCK);

export const gritSampler = (device: GPUDevice): GPUSampler => device.createSampler({ label: 'grit', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
