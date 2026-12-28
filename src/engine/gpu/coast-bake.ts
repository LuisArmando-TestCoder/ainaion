/** @central The shore of a wide salt flat, worked out once and kept in a picture, because a painter that asks for it many times in one pixel cannot afford its noise each time. It holds metres from where the salt ends, once with the wander of the coast alone, for the water, and once with its frays, for the salt. `coastReadWgsl` reads it back under the names that the salt land itself uses. */
import type { SaltLand } from '../world/salt-land.ts';
import { computePipeline, type Late } from './late-pipeline.ts';
import { f } from './shaders/wgsl-values.ts';

export const COAST = { side: 1024, group: 8 } as const;

export const coastBakeWgsl = (noise: string, salt: SaltLand): string => `
${noise}
${salt.wgsl}
@group(0) @binding(0) var coast: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(${COAST.group}, ${COAST.group})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let place = ((vec2f(id.xy) + 0.5) / ${f(COAST.side)} - 0.5) * ${f(salt.across)};
  let direction = saltDirection(place);
  let shored = saltMetres(direction, place) + saltShore(place) - ${f(salt.saltEnds)};
  textureStore(coast, id.xy, vec4f(shored, shored + saltFrays(place), 0.0, 1.0));
}
`;

export const coastReadWgsl = (salt: SaltLand, picture: string, sampler: string): string => `
${salt.from}
fn coastAt(direction: vec3f) -> vec2f {
  return textureSampleLevel(${picture}, ${sampler}, saltPlace(direction) / ${f(salt.across)} + 0.5, 0.0).rg + ${f(salt.saltEnds)};
}

fn saltOn(direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return 0.0;
  }
  return saltFrom(coastAt(direction).y);
}

fn saltInland(direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return SALT_FRINGE;
  }
  return saltInlandFrom(coastAt(direction).y);
}

fn saltShoreAt(direction: vec3f) -> vec2f {
  if (!isBySalt(direction)) {
    return vec2f(SALT_FRINGE, -1.0);
  }
  let shored = coastAt(direction);
  return vec2f(saltInlandFrom(shored.y), saltWaterFrom(shored.x));
}

fn saltFilmDeep(direction: vec3f) -> f32 {
  if (!isBySalt(direction)) {
    return 0.0;
  }
  return saltFilmFrom(coastAt(direction).x);
}
`;

export interface CoastPicture {
  readonly view: GPUTextureView;
  readonly bake: () => void;
}

export function createCoastPicture(device: GPUDevice, noise: string, salt: SaltLand): CoastPicture {
  const label = 'salt coast';
  const picture = device.createTexture({ label, size: [COAST.side, COAST.side], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: 'write-only', format: 'rgba16float' } }] });
  const view = picture.createView();
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: view }] });
  const module = device.createShaderModule({ label, code: coastBakeWgsl(noise, salt) });
  const pipeline: Late<GPUComputePipeline> = computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint: 'main' } });
  let isBaked = false;
  return {
    view,
    bake: () => {
      if (isBaked) return;
      isBaked = true;
      const encoder = device.createCommandEncoder({ label });
      const pass = encoder.beginComputePass({ label });
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(COAST.side / COAST.group, COAST.side / COAST.group);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
