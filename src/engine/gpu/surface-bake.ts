import { CHUNK_COUNT, HEIGHTS_PER_CHUNK } from '../world/cube-sphere.ts';
import { WORLD_WGSL } from '../world/world.wgsl.ts';
import { biomeWgsl, BROAD_NORMAL_WGSL } from './shaders/biome.wgsl.ts';
import { CUBE_SPHERE_WGSL, TERRAIN_FIELD_WGSL } from './shaders/terrain-field.wgsl.ts';

const WORKGROUP = 64;
export const SURFACE_WORDS = 2;
export const TONE_WGSL = `
fn surfaceTone(p: vec3f) -> f32 {
  return 0.5 + 0.5 * gradientNoise3(p * 0.07, SEED + 13u);
}
`;

export function surfaceBakeWgsl(seed: number): string {
  return `
${WORLD_WGSL}
const SEED: u32 = ${seed >>> 0}u;
${CUBE_SPHERE_WGSL}
@group(0) @binding(0) var<storage, read> heights: array<f32>;
@group(0) @binding(1) var<storage, read_write> surface: array<u32>;
${TERRAIN_FIELD_WGSL}
${biomeWgsl(seed)}
${BROAD_NORMAL_WGSL}
${TONE_WGSL}

@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= CHUNK_COUNT * HEIGHTS_PER_CHUNK) {
    return;
  }
  let chunk = index / HEIGHTS_PER_CHUNK;
  let local = index - chunk * HEIGHTS_PER_CHUNK;
  let i = f32(local % HEIGHT_SIDE) - 1.0;
  let j = f32(local / HEIGHT_SIDE) - 1.0;
  let p = gridDirection(chunk, i, j) * (PLANET_RADIUS + heights[index]);
  let biome = biomeAt(p, broadNormal(p));
  surface[index * ${SURFACE_WORDS}u] = pack4x8unorm(vec4f(biome.rock, biome.snow, biome.meadow, biome.sand));
  surface[index * ${SURFACE_WORDS}u + 1u] = pack4x8unorm(vec4f(biome.dry, biome.scree, biome.straw, surfaceTone(p)));
}
`;
}

export function bakeSurface(device: GPUDevice, seed: number, heights: GPUBuffer): GPUBuffer {
  const count = CHUNK_COUNT * HEIGHTS_PER_CHUNK;
  const surface = device.createBuffer({ label: 'terrain surface', size: count * SURFACE_WORDS * 4, usage: GPUBufferUsage.STORAGE });
  const pipeline = device.createComputePipeline({ label: 'surface bake', layout: 'auto', compute: { module: device.createShaderModule({ label: 'surface bake', code: surfaceBakeWgsl(seed) }), entryPoint: 'main' } });
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: heights } }, { binding: 1, resource: { buffer: surface } }] }));
  pass.dispatchWorkgroups(Math.ceil(count / WORKGROUP));
  pass.end();
  device.queue.submit([encoder.finish()]);
  return surface;
}
