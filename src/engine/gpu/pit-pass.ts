/** @central Draws dug pits: a vertex buffer that is rewritten whenever the dug volume changes, lit like every other surface. */
import type { MeshBall } from '../mesh/measured.ts';
import { inPicture, type Picture } from '../world/in-view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { pitWgsl } from './shaders/pit.wgsl.ts';
import type { GroundLayers } from './ground-layers.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface PitVertices {
  readonly vertices: Float32Array;
  readonly vertexCount: number;
  readonly ball: MeshBall;
}

export interface PitPass {
  readonly upload: (mesh: PitVertices) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Picture) => number;
}

export const MOST_PIT_VERTICES = 240000;
const FLOAT_BYTES = 4;
const VERTEX_BYTES = 9 * FLOAT_BYTES;
const NOTHING_DUG: MeshBall = { middle: [0, 0, 0], reach: 0 };

export function createPitPass(device: GPUDevice, world: WorldResources, layers: GroundLayers, plan: PlanetPlan): PitPass {
  const module = shaderOf(device, { label: 'pits', code: pitWgsl(plan) });
  const vertices = device.createBuffer({ label: 'pit vertices', size: MOST_PIT_VERTICES * VERTEX_BYTES, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const pipeline = renderPipeline(device, {
    label: 'pits',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layers.layout] }),
    vertex: {
      module,
      entryPoint: 'pitVertex',
      buffers: [
        {
          arrayStride: VERTEX_BYTES,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 3 * FLOAT_BYTES, format: 'float32x3' },
            { shaderLocation: 2, offset: 6 * FLOAT_BYTES, format: 'float32x3' },
          ],
        },
      ],
    },
    fragment: { module, entryPoint: 'pitFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  let count = 0;
  let { middle, reach } = NOTHING_DUG;

  return {
    upload: (mesh) => {
      count = Math.min(mesh.vertexCount, MOST_PIT_VERTICES);
      ({ middle, reach } = mesh.ball);
      if (count > 0) device.queue.writeBuffer(vertices, 0, mesh.vertices.buffer as ArrayBuffer, mesh.vertices.byteOffset, count * VERTEX_BYTES);
    },
    draw: (pass, view) => {
      if (count === 0 || !inPicture(view)(middle, reach)) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, layers.group);
      pass.setVertexBuffer(0, vertices);
      pass.draw(count);
      return count / 3;
    },
  };
}
