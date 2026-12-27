import { CHUNK_COUNT, HEIGHTS_PER_CHUNK } from '../src/engine/world/index.ts';

export interface Bakes {
  readonly heights: string;
  readonly surface: string;
}

export interface BakeReport {
  readonly bake: string;
  readonly numbers: number;
  readonly different: number;
}

const POINTS = CHUNK_COUNT * HEIGHTS_PER_CHUNK;
const WORKGROUP = 64;
const WORD_BYTES = 4;
const COVER_WORDS = 2;

async function baked(device: GPUDevice, { heights, surface }: Bakes): Promise<readonly Uint32Array[]> {
  const stored = (words: number): GPUBuffer => device.createBuffer({ size: words * WORD_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const [ground, cover] = [stored(POINTS), stored(POINTS * COVER_WORDS)];
  const run = async (code: string, buffers: readonly GPUBuffer[]): Promise<void> => {
    const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })) }));
    pass.dispatchWorkgroups(Math.ceil(POINTS / WORKGROUP));
    pass.end();
    device.queue.submit([encoder.finish()]);
  };
  await run(heights, [ground]);
  await run(surface, [ground, cover]);
  return Promise.all([ground, cover].map(async (buffer) => {
    const copy = device.createBuffer({ size: buffer.size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(buffer, 0, copy, 0, buffer.size);
    device.queue.submit([encoder.finish()]);
    await copy.mapAsync(GPUMapMode.READ);
    return new Uint32Array(copy.getMappedRange().slice(0));
  }));
}

export async function compareBakes(before: Bakes, now: Bakes): Promise<readonly BakeReport[]> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const older = await baked(device, before);
  const newer = await baked(device, now);
  return ['height of the ground', 'cover of the ground'].map((bake, which) => ({ bake, numbers: older[which]!.length, different: older[which]!.reduce((sum, word, at) => sum + Number(word !== newer[which]![at]), 0) }));
}

declare global {
  interface Window {
    compareBakes?: typeof compareBakes;
  }
}

window.compareBakes = compareBakes;
