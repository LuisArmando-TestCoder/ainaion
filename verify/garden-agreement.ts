import { createRng } from '../src/engine/rng/rng.ts';
import { GARDEN_GROUNDS, gardenAt, GARDENS, gardenSites } from '../src/engine/world/garden.ts';
import { GARDEN_WGSL } from '../src/engine/world/garden.wgsl.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { WORLD_WGSL } from '../src/engine/world/world.wgsl.ts';

const PER_GARDEN = 256;
const AROUND = 1.3;

function pointsInGardens(seed: number): Float32Array {
  const random = createRng(seed + 199);
  const sites = gardenSites(seed);
  const points = new Float32Array(sites.length * PER_GARDEN * 4);
  sites.forEach((site, index) => {
    for (let sample = 0; sample < PER_GARDEN; sample++) {
      const x = (random() * 2 - 1) * GARDENS.halfSide * AROUND;
      const y = (random() * 2 - 1) * GARDENS.halfSide * AROUND;
      const raw = [0, 1, 2].map((axis) => site.centre[axis]! + site.east[axis]! * x + site.north[axis]! * y);
      const scale = PLANET.radius / Math.hypot(raw[0]!, raw[1]!, raw[2]!);
      points.set([Math.fround(raw[0]! * scale), Math.fround(raw[1]! * scale), Math.fround(raw[2]! * scale), 0], (index * PER_GARDEN + sample) * 4);
    }
  });
  return points;
}

async function gpuGardens(device: GPUDevice, points: Float32Array, seed: number): Promise<Float32Array> {
  const module = device.createShaderModule({
    code: `${WORLD_WGSL}
const SEED: u32 = ${seed >>> 0}u;
${GARDEN_WGSL}
@group(0) @binding(0) var<storage, read> points: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x < arrayLength(&results)) {
    results[id.x] = vec4f(gardenAt(points[id.x].xyz), 0.0, 0.0);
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
  pass.dispatchWorkgroups(Math.ceil(points.length / 4 / 64));
  pass.end();
  encoder.copyBufferToBuffer(output, 0, readback, 0, points.byteLength);
  device.queue.submit([encoder.finish()]);
  await readback.mapAsync(GPUMapMode.READ);
  return new Float32Array(readback.getMappedRange().slice(0));
}

export interface GardenAgreement {
  readonly samples: number;
  readonly inGardens: number;
  readonly disagreeing: number;
}

export async function measureGardenAgreement(seed: number): Promise<GardenAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const points = pointsInGardens(seed);
  const gpu = await gpuGardens(device, points, seed);
  const samples = points.length / 4;
  let disagreeing = 0;
  let inGardens = 0;
  for (let i = 0; i < samples; i++) {
    const cpu = gardenAt([points[i * 4]!, points[i * 4 + 1]!, points[i * 4 + 2]!], seed);
    const sameGround = GARDEN_GROUNDS.indexOf(cpu.ground) === gpu[i * 4];
    const sameSpecies = cpu.ground !== 'bed' || Math.abs(cpu.species - gpu[i * 4 + 1]!) < 0.01;
    if (cpu.ground !== 'outside') inGardens++;
    if (!sameGround || !sameSpecies) disagreeing++;
  }
  return { samples, inGardens, disagreeing };
}

declare global {
  interface Window {
    measureGardenAgreement?: typeof measureGardenAgreement;
  }
}

window.measureGardenAgreement = measureGardenAgreement;
