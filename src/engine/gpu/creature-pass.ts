import type { MeshBall } from '../mesh/measured.ts';
import type { Picture } from '../world/in-view.ts';
import { ballRound, ballsOfRows, seenRuns } from './seen-runs.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { OPEN_SPACE, type Plane } from '../world/portal.ts';
import { createCapsuleMesh } from './capsule-mesh.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { creatureWgsl } from './shaders/creature.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

type Point = readonly [number, number, number];

export interface CapsuleInstance {
  readonly from: Point;
  readonly to: Point;
  readonly fromRadius: number;
  readonly toRadius: number;
  readonly fromColor: Point;
  readonly toColor: Point;
  readonly glow?: number;
  readonly clip?: Plane;
}

export interface CreaturePass {
  readonly upload: (capsules: Float32Array, count: number) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Picture) => void;
}

export const CAPSULE_FLOATS = 20;
export const MOST_CAPSULES = 512;

export function packCapsules(capsules: readonly CapsuleInstance[], target: Float32Array): number {
  const count = Math.min(capsules.length, Math.floor(target.length / CAPSULE_FLOATS));
  capsules.slice(0, count).forEach((capsule, index) =>
    target.set([...capsule.from, capsule.fromRadius, ...capsule.to, capsule.toRadius, ...capsule.fromColor, capsule.glow ?? 0, ...capsule.toColor, capsule.glow ?? 0, ...(capsule.clip ?? OPEN_SPACE)], index * CAPSULE_FLOATS),
  );
  return count;
}

export function createCreaturePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): CreaturePass {
  const mesh = createCapsuleMesh();
  const module = shaderOf(device, { label: 'creatures', code: creatureWgsl(plan) });
  const vertices = device.createBuffer({ label: 'capsule vertices', size: mesh.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vertices, 0, mesh.vertices);
  const indexBytes = Math.ceil(mesh.indices.byteLength / 4) * 4;
  const indices = device.createBuffer({ label: 'capsule indices', size: indexBytes, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  const paddedIndices = new Uint16Array(indexBytes / 2);
  paddedIndices.set(mesh.indices);
  device.queue.writeBuffer(indices, 0, paddedIndices);
  const instances = device.createBuffer({ label: 'creature capsules', size: MOST_CAPSULES * CAPSULE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const instanceLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const pipeline = renderPipeline(device, {
    label: 'creatures',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, instanceLayout] }),
    vertex: { module, entryPoint: 'vertexMain', buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }] },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const group = device.createBindGroup({ layout: instanceLayout, entries: [{ binding: 0, resource: { buffer: instances } }] });
  let balls: readonly MeshBall[] = [];

  return {
    upload: (capsules, capsuleCount) => {
      const count = Math.min(capsuleCount, MOST_CAPSULES);
      balls = ballsOfRows(capsules, CAPSULE_FLOATS, count, (at) => ballRound([at(0), at(1), at(2)], [at(4), at(5), at(6)], Math.max(at(3), at(7))));
      device.queue.writeBuffer(instances, 0, capsules.buffer, capsules.byteOffset, count * CAPSULE_FLOATS * 4);
    },
    draw: (pass, view) => {
      const runs = seenRuns(view, balls);
      if (runs.length === 0) return;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint16');
      runs.forEach(({ first, count }) => pass.drawIndexed(mesh.indices.length, count, 0, 0, first));
    },
  };
}
