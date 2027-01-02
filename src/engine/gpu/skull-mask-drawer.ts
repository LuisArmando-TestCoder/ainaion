/** @central Draws the skull mask on everybody who wears one. It lies on the bone of the head and nothing else moves it, so it stays on through every movement. Each wearer is one row: how the head is turned, where the mask lies and how large it is, the passage that cuts them, and whether they are the being. A level of the mask (mesh/skull-mask-mesh.ts) is carved beside the running world the first time somebody is near enough to ask for it; until it is there the nearest one that is there stands in, so nobody who never sees a mask pays for one. */
import { distanceBetween } from '../math/vec3.ts';
import { maskOnHead } from '../mesh/skull-mask-fit.ts';
import { MASK_LEVELS, MASK_MESH, type MaskLevel, maskLevelAt, type MaskMesh } from '../mesh/skull-mask-mesh.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { CloudNoise } from './cloud-noise.ts';
import type { GarmentDrawer } from './garments-pass.ts';
import { gritSampler } from './grit-bake.ts';
import type { HallAir } from './hall-air.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { MASK_ROWS, skullMaskWgsl } from './shaders/skull-mask.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export type CarveMask = (level: MaskLevel) => Promise<MaskMesh>;

const ROW_FLOATS = 16;

const VERTICES: GPUVertexBufferLayout = {
  arrayStride: MASK_MESH.bytes,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'snorm8x4' },
    { shaderLocation: 2, offset: 16, format: 'snorm8x4' },
    { shaderLocation: 3, offset: 20, format: 'snorm8x4' },
    { shaderLocation: 4, offset: 24, format: 'unorm8x4' },
    { shaderLocation: 5, offset: 28, format: 'unorm16x2' },
  ],
};

interface Shelved {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
}

function createMaskShelf(device: GPUDevice, carve: CarveMask): (wanted: MaskLevel) => Shelved | undefined {
  const shelved = new Map<MaskLevel, Shelved>();
  const asked = new Set<MaskLevel>();
  const filled = (data: ArrayBuffer | Uint32Array<ArrayBuffer>, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label: 'skull mask', size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const ask = (level: MaskLevel): void => {
    if (asked.has(level)) return;
    asked.add(level);
    carve(level).then(({ vertices, indices }) => shelved.set(level, { vertices: filled(vertices, GPUBufferUsage.VERTEX), indices: filled(indices, GPUBufferUsage.INDEX), count: indices.length }), () => undefined);
  };
  return (wanted) => {
    MASK_LEVELS.slice(0, MASK_LEVELS.indexOf(wanted) + 1).forEach(ask);
    const place = MASK_LEVELS.indexOf(wanted);
    const nearest = MASK_LEVELS.filter((level) => shelved.has(level)).sort((one, other) => Math.abs(MASK_LEVELS.indexOf(one) - place) - Math.abs(MASK_LEVELS.indexOf(other) - place))[0];
    return nearest && shelved.get(nearest);
  };
}

export function createSkullMaskDrawer(device: GPUDevice, world: WorldResources, plan: PlanetPlan, noise: CloudNoise, air: HallAir, carve: CarveMask): GarmentDrawer {
  const label = 'skull mask';
  const rows = new Float32Array(MASK_ROWS * ROW_FLOATS);
  const buffer = device.createBuffer({ label, size: rows.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    ],
  });
  const group = device.createBindGroup({
    label,
    layout,
    entries: [
      { binding: 0, resource: { buffer } },
      { binding: 1, resource: noise.grit.createView() },
      { binding: 2, resource: noise.lumps.createView() },
      { binding: 3, resource: gritSampler(device) },
    ],
  });
  const module = shaderOf(device, { label, code: skullMaskWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout, air.layout] }),
    vertex: { module, entryPoint: 'maskVertex', buffers: [VERTICES] },
    fragment: { module, entryPoint: 'maskFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const shelf = createMaskShelf(device, carve);
  let levels: readonly MaskLevel[] = [];
  return {
    upload: (worn, { camera }) => {
      const places = worn.slice(0, MASK_ROWS).map(({ body, bones, clip, isOwn }) => ({ ...maskOnHead(body, bones), clip, isOwn }));
      places.forEach(({ turn, at, size, clip, isOwn }, row) => rows.set([...turn, ...at, size, ...clip, Number(isOwn), 0, 0, 0], row * ROW_FLOATS));
      device.queue.writeBuffer(buffer, 0, rows, 0, places.length * ROW_FLOATS);
      levels = places.map(({ at, size }) => maskLevelAt(distanceBetween(at, camera) / size));
    },
    draw: (pass, seen) => {
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, air.group);
      for (const place of seen) {
        const mesh = levels[place] && shelf(levels[place]);
        if (!mesh) continue;
        pass.setVertexBuffer(0, mesh.vertices);
        pass.setIndexBuffer(mesh.indices, 'uint32');
        pass.drawIndexed(mesh.count, 1, 0, 0, place);
      }
    },
  };
}
