/** @central Draws the torn outcrop the rift opens in, and lets it cast into the shade pictures beside the trees and rocks. It holds nothing until the rift has been worked out. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { add, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { CAVE_VERTEX_BYTES } from '../mesh/cave/cave-mesh.ts';
import type { RockSkin } from '../mesh/cave/cave-load.ts';
import type { CaveSpace } from '../world/cave/cave-space.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import { renderPipeline } from './late-pipeline.ts';
import { ROCK_INSTANCE_FLOATS } from './rock-lists.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { caveMouthWgsl } from './shaders/cave-mouth.wgsl.ts';
import { ROCK_CAST_WGSL } from './shaders/rock-cast.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { CloudNoise } from './cloud-noise.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const MOUTH_SEEN = { within: 420, castsWithin: 110 } as const;

export const caveVertexBuffer: GPUVertexBufferLayout = {
  arrayStride: CAVE_VERTEX_BYTES,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'snorm8x4' },
    { shaderLocation: 2, offset: 16, format: 'unorm8x4' },
    { shaderLocation: 3, offset: 20, format: 'unorm8x4' },
    { shaderLocation: 4, offset: 24, format: 'snorm8x4' },
  ],
};

export interface MouthShelf {
  readonly placed: GPUBuffer;
  readonly fill: (skin: RockSkin) => void;
  readonly draw: (pass: GPURenderPassEncoder, isShown: (middle: Vec3, reach: number) => boolean) => number;
}

export function createMouthShelf(device: GPUDevice, { up, across, foot }: Pick<CaveSpace, 'up' | 'across' | 'foot'>): MouthShelf {
  const label = 'cave mouth';
  const placed = device.createBuffer({ label, size: ROCK_INSTANCE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(placed, 0, new Float32Array([...foot, 1, ...across, 0]));
  const inward = normalize(cross(across, up));
  let shown: { readonly vertices: GPUBuffer; readonly indices: GPUBuffer; readonly count: number; readonly middle: Vec3; readonly reach: number } | undefined;
  return {
    placed,
    fill: ({ vertices: bytes, triangles, tiles }) => {
      const vertices = device.createBuffer({ label, size: bytes.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      const indices = device.createBuffer({ label, size: triangles.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(vertices, 0, bytes);
      device.queue.writeBuffer(indices, 0, triangles);
      const { centre, radius, count } = tiles[0]!;
      shown = { vertices, indices, count, reach: radius, middle: add(foot, add(scale(across, centre[0]), add(scale(up, centre[1]), scale(inward, centre[2])))) };
    },
    draw: (pass, isShown) => {
      if (!shown || !isShown(shown.middle, shown.reach)) return 0;
      pass.setVertexBuffer(0, shown.vertices);
      pass.setIndexBuffer(shown.indices, 'uint16');
      pass.drawIndexed(shown.count);
      return shown.count / 3;
    },
  };
}

export interface CaveMouthPass {
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

export function createCaveMouthPass(device: GPUDevice, world: WorldResources, noise: CloudNoise, plan: PlanetPlan, shelves: readonly MouthShelf[]): CaveMouthPass {
  const label = 'cave mouth';
  const layout = device.createBindGroupLayout({ label, entries: [
    { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
    { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
  ] });
  const module = device.createShaderModule({ label, code: caveMouthWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'mouthVertex', buffers: [caveVertexBuffer] },
    fragment: { module, entryPoint: 'mouthFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const groups = shelves.map(({ placed }) => device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: placed } }, { binding: 1, resource: noise.shape.createView() }, { binding: 2, resource: device.createSampler({ label, addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' }) }] }));
  return {
    draw: (pass, view) => shelves.reduce((triangles, shelf, which) => triangles + shelf.draw(pass, (middle, reach) => {
      if (distanceBetween(middle, view.camera) - reach > MOUTH_SEEN.within || !isOverHorizon(view.camera, middle, reach) || !sphereTouches(sidePlanes(view.viewProjection), middle, reach)) return false;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, groups[which]!);
      return true;
    }), 0),
  };
}

export function createMouthShade(device: GPUDevice, map: TreeShadeMap, shelves: readonly MouthShelf[]): ShadeCaster {
  const label = 'cave mouth cast';
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const module = device.createShaderModule({ label, code: ROCK_CAST_WGSL });
  const pipelines = TREE_SHADE.reaches.map((reach) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach }, buffers: [caveVertexBuffer] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  }));
  const groups = shelves.map(({ placed }) => device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: map.lens } }, { binding: 1, resource: { buffer: placed } }] }));
  let around: Vec3 = [0, 0, 0];
  return {
    gather: (at) => {
      around = at;
    },
    draw: (pass, layer) => {
      shelves.forEach((shelf, which) => shelf.draw(pass, (middle, reach) => {
        if (distanceBetween(middle, around) - reach > MOUTH_SEEN.castsWithin) return false;
        pass.setPipeline(pipelines[layer]!.now);
        pass.setBindGroup(0, groups[which]!);
        return true;
      }));
    },
  };
}
