import { FOOTPRINT } from '../world/terrain-params.ts';
import { GRID_SIZE } from './shaders/common.wgsl.ts';
import { terrainWgsl } from './shaders/terrain.wgsl.ts';
import type { RenderTargets } from './render-targets.ts';

export interface TerrainPass {
  readonly footprints: GPUBuffer;
  readonly bake: (encoder: GPUCommandEncoder) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

const VERTEX_COUNT = GRID_SIZE * GRID_SIZE;

function gridIndices(): Uint32Array {
  const indices = new Uint32Array((GRID_SIZE - 1) * (GRID_SIZE - 1) * 6);
  let cursor = 0;
  for (let row = 0; row < GRID_SIZE - 1; row++) {
    for (let column = 0; column < GRID_SIZE - 1; column++) {
      const a = row * GRID_SIZE + column;
      const b = a + GRID_SIZE;
      indices.set([a, b, a + 1, a + 1, b, b + 1], cursor);
      cursor += 6;
    }
  }
  return indices;
}

export function createTerrainPass(device: GPUDevice, targets: RenderTargets, frame: GPUBuffer, seed: number): TerrainPass {
  const module = device.createShaderModule({ label: 'terrain', code: terrainWgsl(seed) });
  const cells = device.createBuffer({ size: VERTEX_COUNT * 8, usage: GPUBufferUsage.STORAGE });
  const footprints = device.createBuffer({ size: FOOTPRINT.capacity * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const indexData = gridIndices();
  const indices = device.createBuffer({ size: indexData.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(indices, 0, indexData);

  const bakePipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'bake' } });
  const bakeGroup = device.createBindGroup({
    layout: bakePipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frame } },
      { binding: 1, resource: { buffer: cells } },
    ],
  });

  const drawPipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: targets.format }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: targets.depthFormat, depthWriteEnabled: true, depthCompare: 'greater' },
    multisample: { count: targets.sampleCount },
  });
  const drawGroup = device.createBindGroup({
    layout: drawPipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frame } },
      { binding: 2, resource: { buffer: cells } },
      { binding: 3, resource: { buffer: footprints } },
    ],
  });

  return {
    footprints,
    bake: (encoder) => {
      const pass = encoder.beginComputePass({ label: 'terrain bake' });
      pass.setPipeline(bakePipeline);
      pass.setBindGroup(0, bakeGroup);
      pass.dispatchWorkgroups(Math.ceil(VERTEX_COUNT / 64));
      pass.end();
    },
    draw: (pass) => {
      pass.setPipeline(drawPipeline);
      pass.setBindGroup(0, drawGroup);
      pass.setIndexBuffer(indices, 'uint32');
      pass.drawIndexed(indexData.length);
    },
  };
}
