import { createRng } from '../src/engine/rng/rng.ts';
import { height } from '../src/engine/world/noise.ts';
import { WORLD_WGSL } from '../src/engine/world/world.wgsl.ts';

const SAMPLES = 4096;
const SPREAD = 6000;

export interface AgreementReport {
  readonly samples: number;
  readonly maxError: number;
  readonly worst: readonly [number, number];
}

async function gpuHeights(device: GPUDevice, points: Float32Array, seed: number): Promise<Float32Array> {
  const module = device.createShaderModule({
    code: `${WORLD_WGSL}
@group(0) @binding(0) var<storage, read> points: array<vec2f>;
@group(0) @binding(1) var<storage, read_write> heights: array<f32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x < arrayLength(&heights)) {
    heights[id.x] = height(points[id.x], ${seed >>> 0}u);
  }
}`,
  });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
  const input = device.createBuffer({ size: points.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const output = device.createBuffer({ size: points.byteLength / 2, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const readback = device.createBuffer({ size: points.byteLength / 2, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(input, 0, points);
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: input } }, { binding: 1, resource: { buffer: output } }] }));
  pass.dispatchWorkgroups(Math.ceil(points.length / 2 / 64));
  pass.end();
  encoder.copyBufferToBuffer(output, 0, readback, 0, readback.size);
  device.queue.submit([encoder.finish()]);
  await readback.mapAsync(GPUMapMode.READ);
  return new Float32Array(readback.getMappedRange().slice(0));
}

export async function measureAgreement(seed: number): Promise<AgreementReport> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const random = createRng(seed);
  const points = new Float32Array(SAMPLES * 2).map(() => (random() - 0.5) * SPREAD);
  const gpu = await gpuHeights(device, points, seed);
  let maxError = 0;
  let worst: readonly [number, number] = [0, 0];
  for (let i = 0; i < SAMPLES; i++) {
    const error = Math.abs(gpu[i]! - height(points[i * 2]!, points[i * 2 + 1]!, seed));
    if (error > maxError) {
      maxError = error;
      worst = [points[i * 2]!, points[i * 2 + 1]!];
    }
  }
  return { samples: SAMPLES, maxError, worst };
}

declare global {
  interface Window {
    measureAgreement?: typeof measureAgreement;
  }
}

window.measureAgreement = measureAgreement;
