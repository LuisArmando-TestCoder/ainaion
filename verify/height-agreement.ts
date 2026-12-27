import { createRng } from '../src/engine/rng/rng.ts';
import { gradientNoise3 } from '../src/engine/world/noise.ts';
import { heightOf, heightWgsl, type PlanetPlan } from '../src/engine/world/planet-recipe.ts';
import { worldWgsl } from '../src/engine/world/world.wgsl.ts';
import { type Compared, COMPARED } from './compared-planets.ts';

const SAMPLES = 4096;
const NOISE_SPREAD = 400;

export interface AgreementReport {
  readonly samples: number;
  readonly heightError: number;
  readonly noiseError: number;
}

async function gpuEvaluate(device: GPUDevice, points: Float32Array, plan: PlanetPlan): Promise<Float32Array> {
  const module = device.createShaderModule({
    code: `${worldWgsl(plan.recipe)}
${heightWgsl(plan)}
@group(0) @binding(0) var<storage, read> points: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> results: array<vec2f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x < arrayLength(&results)) {
    let p = points[id.x];
    results[id.x] = vec2f(surfaceHeight(p.xyz), gradientNoise3(p.xyz * p.w, ${plan.seed >>> 0}u));
  }
}`,
  });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
  const resultBytes = (points.length / 4) * 8;
  const input = device.createBuffer({ size: points.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const output = device.createBuffer({ size: resultBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const readback = device.createBuffer({ size: resultBytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(input, 0, points);
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: input } }, { binding: 1, resource: { buffer: output } }] }));
  pass.dispatchWorkgroups(Math.ceil(points.length / 4 / 64));
  pass.end();
  encoder.copyBufferToBuffer(output, 0, readback, 0, resultBytes);
  device.queue.submit([encoder.finish()]);
  await readback.mapAsync(GPUMapMode.READ);
  return new Float32Array(readback.getMappedRange().slice(0));
}

function spherePoints(seed: number, radius: number): Float32Array {
  const random = createRng(seed);
  const points = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) {
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - z * z) * radius;
    points.set([ring * Math.cos(angle), ring * Math.sin(angle), z * radius, (random() * NOISE_SPREAD) / radius], i * 4);
  }
  return points;
}

export async function measureAgreement(seed: number, planet: Compared = 'first'): Promise<AgreementReport> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const recipe = COMPARED[planet];
  const surfaceHeight = heightOf(recipe);
  const points = spherePoints(seed, recipe.shape.radius);
  const gpu = await gpuEvaluate(device, points, { recipe, seed });
  let heightError = 0;
  let noiseError = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const x = points[i * 4]!;
    const y = points[i * 4 + 1]!;
    const z = points[i * 4 + 2]!;
    const scale = points[i * 4 + 3]!;
    heightError = Math.max(heightError, Math.abs(gpu[i * 2]! - surfaceHeight(x, y, z, seed)));
    noiseError = Math.max(noiseError, Math.abs(gpu[i * 2 + 1]! - gradientNoise3(Math.fround(x * scale), Math.fround(y * scale), Math.fround(z * scale), seed)));
  }
  return { samples: SAMPLES, heightError, noiseError };
}

declare global {
  interface Window {
    measureAgreement?: typeof measureAgreement;
  }
}

window.measureAgreement = measureAgreement;
