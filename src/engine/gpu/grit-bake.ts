/** @central Bakes the noise of grit-noise.wgsl.ts once, with all its coarser levels, and gives the sampler that blends between them. */
import { shaderOf } from './late-pipeline.ts';
import { GRIT, GRIT_BAKE_WGSL, GRIT_LEVEL_WGSL } from './shaders/grit-noise.wgsl.ts';

const GROUP = 4;

export function bakeGrit(device: GPUDevice): GPUTexture {
  const { size, levels } = GRIT;
  const label = 'grit';
  const texture = device.createTexture({ label, size: [size, size, size], dimension: '3d', format: 'rgba16float', mipLevelCount: levels, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
  const pipelineOf = (code: string, entryPoint: string): GPUComputePipeline => device.createComputePipeline({ label, layout: 'auto', compute: { module: shaderOf(device, { label, code }), entryPoint } });
  const [baking, halving] = [pipelineOf(GRIT_BAKE_WGSL, 'bake'), pipelineOf(GRIT_LEVEL_WGSL, 'halve')];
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

export const gritSampler = (device: GPUDevice): GPUSampler => device.createSampler({ label: 'grit', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
