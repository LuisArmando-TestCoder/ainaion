/** @central The red bats, one small mesh drawn once for each bat that flies. Nothing is sent and nothing is drawn while there is none. */
import type { Vec3 } from '../math/vec3.ts';
import type { MeshBall } from '../mesh/measured.ts';
import type { SeesBall } from '../world/in-view.ts';
import { ballsOfRows, seenBalls } from './seen-runs.ts';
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
  readonly draw: (pass: GPURenderPassEncoder, sees: SeesBall) => number;
}

const BAT_REACHES = 1.5;

export function createBatPass(device: GPUDevice, caveLayout: GPUBindGroupLayout, growthBuffer: GPUVertexBufferLayout, worldOf: (at: Vec3) => Vec3): BatPass {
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
  let balls: readonly MeshBall[] = [];
  return {
    look: (rows) => {
      let count = 0;
      for (let from = 0; rows && from < rows.length; from += BAT_ROW_FLOATS) if (rows[from + 3]! > 0) flying.set(rows.subarray(from, from + BAT_ROW_FLOATS), count++ * BAT_ROW_FLOATS);
      balls = ballsOfRows(flying, BAT_ROW_FLOATS, count, (at) => ({ middle: worldOf([at(0), at(1), at(2)]), reach: BAT_REACHES * at(3) }));
      if (count > 0) device.queue.writeBuffer(buffer, 0, flying, 0, count * BAT_ROW_FLOATS);
    },
    draw: (pass, sees) => {
      const runs = seenBalls(sees, balls);
      if (runs.length === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, motions.group);
      pass.setVertexBuffer(0, vertices);
      return runs.reduce((triangles, { first, count }) => {
        pass.draw(corners, count, 0, first);
        return triangles + (corners / 3) * count;
      }, 0);
    },
  };
}
