/** @central Keeps the cloud shell of a planet whose recipe has `clouds`: how deep every spot lies in a cloud, measured once by world/cloudscape.ts, and how much sun and open sky reach it. The light is worked out again a few layers at a time, so it follows the sun and costs little; when the sun leaps, all of it is renewed at once. */
import type { Patient } from '../math/patience.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { CLOUD_SHELL, depthsIn } from '../world/cloudscape.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { computePipeline, shaderOf } from './late-pipeline.ts';
import { CLOUD_WORKGROUP, cloudscapeLightWgsl } from './shaders/cloudscape.wgsl.ts';

export const CLOUD_RENEWAL = { pictures: 8, sunLeaps: 0.03 } as const;

export interface CloudShell {
  readonly view: GPUTextureView;
  readonly sampler: GPUSampler;
  readonly renew: (encoder: GPUCommandEncoder, sky: { readonly sun: Vec3; readonly cloudDrift: Vec3 }) => void;
}

const LIGHTING_BYTES = 48;
const { across, layers } = CLOUD_SHELL;
const LAYERS_EACH = layers / CLOUD_RENEWAL.pictures;

export function* createCloudShellPatiently(device: GPUDevice, { recipe, seed }: PlanetPlan): Patient<CloudShell | undefined> {
  if (!recipe.clouds) return undefined;
  const label = 'cloud shell';
  const texture = (format: GPUTextureFormat, usage: number): GPUTexture => device.createTexture({ label, size: [across, across, layers], dimension: '3d', format, usage: usage | GPUTextureUsage.TEXTURE_BINDING });
  const depth = texture('r8unorm', GPUTextureUsage.COPY_DST);
  device.queue.writeTexture({ texture: depth }, yield* depthsIn(recipe.clouds, recipe.shape.radius, seed), { bytesPerRow: across, rowsPerImage: across }, [across, across, layers]);
  const shell = texture('rgba8unorm', GPUTextureUsage.STORAGE_BINDING);
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear' });
  const visibility = GPUShaderStage.COMPUTE;
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 2, visibility, sampler: { type: 'filtering' } },
      { binding: 3, visibility, storageTexture: { access: 'write-only', format: 'rgba8unorm', viewDimension: '3d' } },
    ],
  });
  const pipeline = computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: shaderOf(device, { label, code: cloudscapeLightWgsl(recipe.clouds, recipe.shape.radius) }), entryPoint: 'lightShell' } });
  const parts = Array.from({ length: CLOUD_RENEWAL.pictures }, () => {
    const uniform = device.createBuffer({ label, size: LIGHTING_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    return { uniform, group: device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: depth.createView() }, { binding: 2, resource: sampler }, { binding: 3, resource: shell.createView() }] }) };
  });
  let next = 0;
  let litBy: Vec3 | undefined;
  return {
    view: shell.createView(),
    sampler,
    renew: (encoder, { sun, cloudDrift }) => {
      const hasLeapt = !litBy || distanceBetween(litBy, sun) > CLOUD_RENEWAL.sunLeaps;
      const due = hasLeapt ? parts.map((_, index) => index) : [next];
      litBy = sun;
      next = (next + 1) % parts.length;
      const pass = encoder.beginComputePass({ label });
      pass.setPipeline(pipeline.now);
      for (const index of due) {
        const { uniform, group } = parts[index]!;
        const values = new ArrayBuffer(LIGHTING_BYTES);
        new Float32Array(values, 0, 8).set([...sun, 0, ...cloudDrift, 0]);
        new Uint32Array(values, 32, 4).set([index * LAYERS_EACH, 0, 0, 0]);
        device.queue.writeBuffer(uniform, 0, values);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(Math.ceil(across / CLOUD_WORKGROUP), Math.ceil(across / CLOUD_WORKGROUP), LAYERS_EACH);
      }
      pass.end();
    },
  };
}
