import { shaderOf } from './late-pipeline.ts';
import { bakeGrit, bakeLumps } from './grit-bake.ts';
import { worleyWgsl } from './shaders/cloud-noise.wgsl.ts';

export interface CloudNoise {
  readonly shape: GPUTexture;
  readonly detail: GPUTexture;
  readonly grit: GPUTexture;
  readonly lumps: GPUTexture;
}

function bakeWorley(device: GPUDevice, size: number, periods: readonly [number, number, number, number], seed: number): GPUTexture {
  const texture = device.createTexture({
    label: `worley ${size}`,
    size: [size, size, size],
    dimension: '3d',
    format: 'rgba8unorm',
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
  });
  const pipeline = device.createComputePipeline({
    layout: 'auto',
    compute: { module: shaderOf(device, { code: worleyWgsl(periods, seed) }), entryPoint: 'bake' },
  });
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }] }));
  pass.dispatchWorkgroups(size / 4, size / 4, size / 4);
  pass.end();
  device.queue.submit([encoder.finish()]);
  return texture;
}

export function createCloudNoise(device: GPUDevice, seed: number): CloudNoise {
  return {
    shape: bakeWorley(device, 64, [3, 6, 12, 24], seed),
    detail: bakeWorley(device, 32, [4, 8, 16, 32], seed + 10),
    grit: bakeGrit(device),
    lumps: bakeLumps(device),
  };
}
