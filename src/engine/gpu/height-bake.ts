import { heightWgsl, type PlanetPlan } from '../world/planet-recipe.ts';
import { cubeSphereOf } from '../world/cube-sphere.ts';
import { worldWgsl } from '../world/world.wgsl.ts';
import { cubeSphereWgsl } from './shaders/terrain-field.wgsl.ts';

const WORKGROUP = 64;

export function bakeWgsl(plan: PlanetPlan): string {
  return `
${worldWgsl(plan.recipe)}
${heightWgsl(plan)}
${cubeSphereWgsl(plan.recipe.shape)}
@group(0) @binding(0) var<storage, read_write> heights: array<f32>;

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
  heights[index] = surfaceHeight(gridDirection(chunk, i, j) * PLANET_RADIUS);
}
`;
}

export function bakeTerrainHeights(device: GPUDevice, plan: PlanetPlan): GPUBuffer {
  const { chunkCount, heightsPerChunk } = cubeSphereOf(plan.recipe.shape);
  const count = chunkCount * heightsPerChunk;
  const heights = device.createBuffer({ label: 'terrain heights', size: count * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const pipeline = device.createComputePipeline({ label: 'height bake', layout: 'auto', compute: { module: device.createShaderModule({ label: 'height bake', code: bakeWgsl(plan) }), entryPoint: 'main' } });
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: heights } }] }));
  pass.dispatchWorkgroups(Math.ceil(count / WORKGROUP));
  pass.end();
  device.queue.submit([encoder.finish()]);
  return heights;
}
