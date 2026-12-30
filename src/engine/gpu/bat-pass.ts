/** @central The red bats, one small mesh drawn once for each bat that flies. Nothing is sent and nothing is drawn while there is none. */
import { BAT_ROW_FLOATS } from '../life/bats/bats.ts';
import { BAT } from '../life/bats/plan.ts';
import { batMesh } from '../mesh/cave/bat-mesh.ts';
import { GROWTH_FLOATS } from '../mesh/cave/growth-shapes.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { animalMotions } from './motions.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { BAT_WGSL } from './shaders/bat.wgsl.ts';

export interface BatPass {
  readonly look: (rows: Float32Array | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder) => number;
}

export function createBatPass(device: GPUDevice, caveLayout: GPUBindGroupLayout, growthBuffer: GPUVertexBufferLayout): BatPass {
  const label = 'cave bats';
  const mesh = batMesh();
  const vertices = device.createBuffer({ label, size: mesh.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vertices, 0, mesh);
  const flying = new Float32Array(BAT.most * BAT_ROW_FLOATS);
  const buffer = device.createBuffer({ label, size: flying.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
  const motions = animalMotions(device, 'tracked');
  const module = shaderOf(device, { label, code: BAT_WGSL });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [caveLayout, layout, motions.layout] }),
    vertex: { module, entryPoint: 'batVertex', buffers: [growthBuffer] },
    fragment: { module, entryPoint: 'batFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const corners = mesh.length / GROWTH_FLOATS;
  let count = 0;
  return {
    look: (rows) => {
      count = 0;
      for (let from = 0; rows && from < rows.length; from += BAT_ROW_FLOATS) if (rows[from + 3]! > 0) flying.set(rows.subarray(from, from + BAT_ROW_FLOATS), count++ * BAT_ROW_FLOATS);
      if (count > 0) device.queue.writeBuffer(buffer, 0, flying, 0, count * BAT_ROW_FLOATS);
    },
    draw: (pass) => {
      if (count === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, motions.group);
      pass.setVertexBuffer(0, vertices);
      pass.draw(corners, count);
      return (corners / 3) * count;
    },
  };
}
