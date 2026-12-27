import { biomeWgsl } from '../src/engine/gpu/shaders/biome.wgsl.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { biomesOf, type Point } from '../src/engine/world/biome.ts';
import { heightOf, type PlanetPlan } from '../src/engine/world/planet-recipe.ts';
import { worldWgsl } from '../src/engine/world/world.wgsl.ts';
import { type Compared, COMPARED } from './compared-planets.ts';

const SAMPLES = 4096;

function groundPoints({ recipe, seed }: PlanetPlan): Float32Array {
  const { shape } = recipe;
  const surfaceHeight = heightOf(recipe);
  const random = createRng(seed + 99);
  const points = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) {
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - z * z);
    const direction = [ring * Math.cos(angle), ring * Math.sin(angle), z];
    const radius = shape.radius + surfaceHeight(direction[0]! * shape.radius, direction[1]! * shape.radius, direction[2]! * shape.radius, seed);
    points.set([direction[0]! * radius, direction[1]! * radius, direction[2]! * radius, 0], i * 4);
  }
  return points;
}

async function gpuBiomes(device: GPUDevice, points: Float32Array, plan: PlanetPlan): Promise<Float32Array> {
  const module = device.createShaderModule({
    code: `${worldWgsl(plan.recipe)}
const SEED: u32 = ${plan.seed >>> 0}u;
${biomeWgsl(plan)}
@group(0) @binding(0) var<storage, read> points: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x < arrayLength(&results)) {
    let p = points[id.x].xyz;
    let biome = biomeAt(p, normalize(p));
    results[id.x] = vec4f(biome.rock, biome.snow, biome.meadow, biome.sand);
  }
}`,
  });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
  const input = device.createBuffer({ size: points.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const output = device.createBuffer({ size: points.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const readback = device.createBuffer({ size: points.byteLength, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(input, 0, points);
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: input } }, { binding: 1, resource: { buffer: output } }] }));
  pass.dispatchWorkgroups(Math.ceil(SAMPLES / 64));
  pass.end();
  encoder.copyBufferToBuffer(output, 0, readback, 0, points.byteLength);
  device.queue.submit([encoder.finish()]);
  await readback.mapAsync(GPUMapMode.READ);
  return new Float32Array(readback.getMappedRange().slice(0));
}

export async function measureBiomeAgreement(seed: number, planet: Compared = 'first'): Promise<{ readonly samples: number; readonly weightError: number }> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const plan = { recipe: COMPARED[planet], seed };
  const { biomeAt } = biomesOf(plan.recipe);
  const points = groundPoints(plan);
  const gpu = await gpuBiomes(device, points, plan);
  let weightError = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const p: Point = [points[i * 4]!, points[i * 4 + 1]!, points[i * 4 + 2]!];
    const radius = Math.hypot(...p);
    const cpu = biomeAt(p, [p[0] / radius, p[1] / radius, p[2] / radius], seed);
    [cpu.rock, cpu.snow, cpu.meadow, cpu.sand].forEach((weight, k) => (weightError = Math.max(weightError, Math.abs(weight - gpu[i * 4 + k]!))));
  }
  return { samples: SAMPLES, weightError };
}

declare global {
  interface Window {
    measureBiomeAgreement?: typeof measureBiomeAgreement;
  }
}

window.measureBiomeAgreement = measureBiomeAgreement;
