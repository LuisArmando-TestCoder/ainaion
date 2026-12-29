/** @central Draws every meteorite of the strand from its number alone, only those the picture can show, on a finer mesh the larger they look (meteorite-lists.ts). It clears the color and depth it is given, and the space whales are drawn into the same pair after it, so each hides the other where it is nearer. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { indexed } from '../mesh/indexed.ts';
import { rockTriangles } from '../mesh/rock-mesh.ts';
import { GONE_WORDS, METEORITE_COUNT, MOST_SHARDS } from '../world/meteorites.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { meteoritesSeen, type Outlook, rockFamilies } from './meteorite-lists.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { meteoriteWgsl } from './shaders/meteorite.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface StruckRocks {
  readonly gone: Uint32Array;
  readonly shards: Float32Array;
  readonly shardCount: number;
}

export interface MeteoritePass {
  readonly upload: (struck: StruckRocks) => void;
  readonly draw: (encoder: GPUCommandEncoder, outlook: Outlook, scene: SceneTargets, into: { readonly color: GPUTexture; readonly depth: GPUTexture }, region?: ScreenRegion) => void;
}

const SPLITS_AT_LEVEL = [0, 1, 2] as const;
const FLOATS_EACH = 3;

export function createMeteoritePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): MeteoritePass {
  const label = 'meteorites';
  const meshes = SPLITS_AT_LEVEL.map((splits) => indexed(rockTriangles(splits), FLOATS_EACH));
  const families = rockFamilies();
  const startsOf = (lengths: readonly number[]): readonly number[] => lengths.map((_, index) => lengths.slice(0, index).reduce((sum, length) => sum + length, 0));
  const buffered = (usage: GPUBufferUsageFlags, blocks: readonly (Float32Array | Uint32Array)[]): GPUBuffer => {
    const starts = startsOf(blocks.map(({ byteLength }) => byteLength));
    const buffer = device.createBuffer({ label, size: blocks.reduce((sum, { byteLength }) => sum + byteLength, 0), usage: usage | GPUBufferUsage.COPY_DST });
    blocks.forEach((block, index) => device.queue.writeBuffer(buffer, starts[index]!, block as Float32Array<ArrayBuffer>));
    return buffer;
  };
  const vertices = buffered(GPUBufferUsage.VERTEX, meshes.map((mesh) => mesh.vertices));
  const indices = buffered(GPUBufferUsage.INDEX, meshes.map((mesh) => mesh.indices));
  const firstIndex = startsOf(meshes.map((mesh) => mesh.indices.length));
  const firstVertex = startsOf(meshes.map((mesh) => mesh.vertices.length / FLOATS_EACH));
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const struck = device.createBuffer({ label, size: (GONE_WORDS + MOST_SHARDS * 4) * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  let shardCount = 0;
  const module = shaderOf(device, { label, code: meteoriteWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'rockVertex', buffers: [{ arrayStride: FLOATS_EACH * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] },
    fragment: { module, entryPoint: 'rockFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const groups = new WeakMap<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = groups.get(scene);
    if (kept) return kept;
    const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: scene.depth.createView() }, { binding: 1, resource: { buffer: struck } }] });
    groups.set(scene, group);
    return group;
  };
  return {
    upload: (hit) => {
      shardCount = hit.shardCount;
      device.queue.writeBuffer(struck, 0, hit.gone as Uint32Array<ArrayBuffer>);
      if (shardCount > 0) device.queue.writeBuffer(struck, GONE_WORDS * 4, hit.shards as Float32Array<ArrayBuffer>, 0, shardCount * 4);
    },
    draw: (encoder, outlook, scene, into, region) => {
      const drawRocks = (pass: GPURenderPassEncoder, level: number, count: number, first: number): void => pass.drawIndexed(meshes[level]!.indices.length, count, firstIndex[level], firstVertex[level], first);
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: into.color.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        depthStencilAttachment: { view: into.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
      confine(pass, region, into.color);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, groupFor(scene));
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      meteoritesSeen(families, outlook).forEach(({ first, count, level }) => drawRocks(pass, level, count, first));
      if (shardCount > 0) drawRocks(pass, meshes.length - 1, shardCount, METEORITE_COUNT);
      pass.end();
    },
  };
}
