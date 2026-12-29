import { shaderOf } from './late-pipeline.ts';
import { multiScatteringBakeWgsl, transmittanceBakeWgsl } from './shaders/atmosphere-bake.wgsl.ts';
import { MULTI_SCATTERING_SIZE, TRANSMITTANCE_SIZE } from './shaders/atmosphere.wgsl.ts';

export interface AtmosphereLuts {
  readonly transmittance: GPUTexture;
  readonly multiScattering: GPUTexture;
  readonly sampler: GPUSampler;
}

const WORKGROUP = 8;

function lutTexture(device: GPUDevice, label: string, width: number, height: number): GPUTexture {
  return device.createTexture({
    label,
    size: [width, height],
    format: 'rgba16float',
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
  });
}

function bake(device: GPUDevice, code: string, entries: (layout: GPUBindGroupLayout) => GPUBindGroup, width: number, height: number): void {
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: shaderOf(device, { code }), entryPoint: 'bake' } });
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, entries(pipeline.getBindGroupLayout(0)));
  pass.dispatchWorkgroups(Math.ceil(width / WORKGROUP), Math.ceil(height / WORKGROUP));
  pass.end();
  device.queue.submit([encoder.finish()]);
}

export function createAtmosphereLuts(device: GPUDevice): AtmosphereLuts {
  const [width, height] = TRANSMITTANCE_SIZE;
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  const transmittance = lutTexture(device, 'transmittance lut', width, height);
  bake(device, transmittanceBakeWgsl(), (layout) => device.createBindGroup({ layout, entries: [{ binding: 0, resource: transmittance.createView() }] }), width, height);
  const multiScattering = lutTexture(device, 'multi-scattering lut', MULTI_SCATTERING_SIZE, MULTI_SCATTERING_SIZE);
  bake(
    device,
    multiScatteringBakeWgsl(),
    (layout) =>
      device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: transmittance.createView() },
          { binding: 1, resource: sampler },
          { binding: 2, resource: multiScattering.createView() },
        ],
      }),
    MULTI_SCATTERING_SIZE,
    MULTI_SCATTERING_SIZE,
  );
  return { transmittance, multiScattering, sampler };
}
