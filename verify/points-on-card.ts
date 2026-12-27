/** @central Works something out on the graphics card for a list of points and brings the answers back, four numbers to a point. `answer` is the WGSL that turns `p` into a vec4f, and `declarations` is what it needs. */
import type { PlanetPlan } from '../src/engine/world/planet-recipe.ts';
import { heightOf } from '../src/engine/world/planet-recipe.ts';
import { createRng } from '../src/engine/rng/rng.ts';

export const SAMPLES = 4096;

export function groundPoints({ recipe, seed }: PlanetPlan): Float32Array {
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

export async function answeredOnCard(device: GPUDevice, points: Float32Array, declarations: string, answer: string, lines: readonly GPUBindGroupEntry[] = []): Promise<Float32Array> {
  const module = device.createShaderModule({
    code: `${declarations}
@group(0) @binding(0) var<storage, read> points: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> results: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x < arrayLength(&results)) {
    let p = points[id.x].xyz;
    results[id.x] = ${answer};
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
  pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: input } }, { binding: 1, resource: { buffer: output } }, ...lines] }));
  pass.dispatchWorkgroups(Math.ceil(SAMPLES / 64));
  pass.end();
  encoder.copyBufferToBuffer(output, 0, readback, 0, points.byteLength);
  device.queue.submit([encoder.finish()]);
  await readback.mapAsync(GPUMapMode.READ);
  return new Float32Array(readback.getMappedRange().slice(0));
}
