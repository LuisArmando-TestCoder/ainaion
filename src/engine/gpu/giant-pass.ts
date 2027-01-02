/** @central Draws the giants: one mesh in several levels of detail, two sheets of pictures that every level shares, and one run of bones per giant. Each draw is one giant of its own height at one level, cut at its own plane, with the share of pixels it owns while two levels cross-fade. Close by, the down of its coat is drawn over the finest level in shells. Until the pictures arrive a giant is plain white. */
import type { MeshBall } from '../mesh/measured.ts';
import { inPicture, type Picture, type SeesBall } from '../world/in-view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { GIANT } from '../life/giant/plan.ts';
import { createSkinParts } from '../life/giant/skin-parts.ts';
import { GIANT_THREADS, type GiantAsset } from '../life/giant/rig.ts';
import { DUAL_QUATERNION_FLOATS, type DualQuaternion, rotateByQuaternion, transformByDualQuaternion } from '../math/dual-quaternion.ts';
import type { Flyer } from '../world/sun-rays.ts';
import { boneThreads } from './bone-threads.ts';
import { coatedTriangles } from './coated-triangles.ts';
import { gritSampler } from './grit-bake.ts';
import { decodedTexture, plainTexture } from './picture-texture.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { GIANT_BONES, GIANT_COUNT, GIANT_DOWN, GIANT_DRAW_FLOATS, GIANT_DRAWS, GIANT_VERTEX_BYTES, giantWgsl } from './shaders/giant.wgsl.ts';
import type { HallAir } from './hall-air.ts';
import { GIANT_SILHOUETTE_WGSL } from './shaders/silhouettes.wgsl.ts';
import type { SilhouetteKind } from './sun-rays-pass.ts';
import type { GiantShown } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export { GIANT_BONES, GIANT_COUNT } from './shaders/giant.wgsl.ts';

export interface GiantPass {
  readonly silhouettes: SilhouetteKind;
  readonly upload: (giants: readonly GiantShown[]) => void;
  readonly draw: (pass: GPURenderPassEncoder, where: 'land' | 'halls', view: Picture) => number;
}

const BONE_BYTES = GIANT_BONES * DUAL_QUATERNION_FLOATS * 4;
const FLAT_RELIEF = [128, 128, 255, 255];
const WHITE = [225, 225, 222, 255];
const SHEET_SIZES = 7;
const GIANT_SPAN = { middle: [0, 0.5, 0], lengths: 1.8, grainApart: 0.29 } as const;

export function giantAloft({ bones, height }: Pick<GiantShown, 'bones' | 'height'>, which: number): Flyer {
  const [real, dual] = [bones.slice(0, 4), bones.slice(4, 8)].map((half) => [...half]) as unknown as [DualQuaternion['real'], DualQuaternion['dual']];
  const [x, y, z] = GIANT_SPAN.middle;
  return { at: transformByDualQuaternion({ real, dual }, [x * height, y * height, z * height]), heading: rotateByQuaternion(real, [1, 0, 0]), back: rotateByQuaternion(real, [0, 1, 0]), metres: height * GIANT_SPAN.lengths, grain: which * GIANT_SPAN.grainApart, haze: 0, lands: false, share: 1, which };
}

export function createGiantPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, asset: GiantAsset, air: HallAir, grit: GPUTexture): GiantPass {
  const label = 'giant';
  if (asset.bones.length !== GIANT_BONES) throw new Error(`the giant has ${asset.bones.length} bones, its shader expects ${GIANT_BONES}`);
  const filled = (data: Uint8Array | Uint32Array | Float32Array, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: Math.ceil(data.byteLength / 4) * 4, usage, mappedAtCreation: true });
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    buffer.unmap();
    return buffer;
  };
  const vertices = filled(asset.vertices, GPUBufferUsage.VERTEX);
  const indices = filled(asset.indices, GPUBufferUsage.INDEX);
  const coated = coatedTriangles(asset);
  const down = filled(coated, GPUBufferUsage.INDEX);
  const threads = filled(boneThreads(asset.bones, asset.vertices, GIANT_THREADS), GPUBufferUsage.UNIFORM);
  const bones = device.createBuffer({ label, size: BONE_BYTES * GIANT_COUNT, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const drawData = new Float32Array(GIANT_DRAW_FLOATS * GIANT_DRAWS);
  const draws = device.createBuffer({ label, size: drawData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 4 });
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | visibility, buffer: { type: 'uniform' } },
      { binding: 2, visibility, texture: { sampleType: 'float' } },
      { binding: 3, visibility, texture: { sampleType: 'float' } },
      { binding: 4, visibility, sampler: { type: 'filtering' } },
      { binding: 5, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 6, visibility, sampler: { type: 'filtering' } },
      { binding: 7, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
    ],
  });
  const module = shaderOf(device, { label, code: giantWgsl(plan, GIANT.height) });
  const skinned: GPUVertexBufferLayout = {
    arrayStride: GIANT_VERTEX_BYTES,
    attributes: [
      { shaderLocation: 0, offset: 0, format: 'snorm16x4' },
      { shaderLocation: 1, offset: 8, format: 'snorm8x4' },
      { shaderLocation: 2, offset: 12, format: 'unorm16x2' },
      { shaderLocation: 3, offset: 16, format: 'uint8x4' },
      { shaderLocation: 4, offset: 20, format: 'unorm8x4' },
    ],
  };
  const drawnBy = (vertexEntry: string, fragmentEntry: string) => renderPipeline(device, {
    label: vertexEntry,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout, air.layout] }),
    vertex: {
      module,
      entryPoint: vertexEntry,
      buffers: [skinned],
    },
    fragment: { module, entryPoint: fragmentEntry, targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const pipeline = drawnBy('giantVertex', 'giantFragment');
  const downPipeline = drawnBy('giantDownVertex', 'giantDownFragment');
  const own = [grit.createView(), gritSampler(device), { buffer: threads }].map((resource, place) => ({ binding: 5 + place, resource }));
  const groupWith = (colour: GPUTexture, relief: GPUTexture): GPUBindGroup =>
    device.createBindGroup({
      label,
      layout,
      entries: [{ binding: 0, resource: { buffer: bones } }, { binding: 1, resource: { buffer: draws } }, { binding: 2, resource: colour.createView() }, { binding: 3, resource: relief.createView() }, { binding: 4, resource: sampler }, ...own],
    });
  let group = groupWith(plainTexture(device, 'rgba8unorm-srgb', WHITE), plainTexture(device, 'rgba8unorm', FLAT_RELIEF));
  void Promise.all([decodedTexture(device, 'rgba8unorm-srgb', asset.colour, SHEET_SIZES), decodedTexture(device, 'rgba8unorm', asset.relief, SHEET_SIZES)]).then(([colour, relief]) => {
    group = groupWith(colour, relief);
  });
  let shown: readonly { readonly level: number; readonly isInHalls: boolean; readonly isGreat: boolean; readonly ball: MeshBall; readonly isMetBy: (sees: SeesBall) => boolean }[] = [];
  const skinMeets = createSkinParts(asset);
  let aloft: readonly Flyer[] = [];
  const plainest = asset.levels.reduce((least, level) => (level.count < least.count ? level : least));
  return {
    silhouettes: {
      part: 'giants',
      code: GIANT_SILHOUETTE_WGSL,
      layout,
      buffers: [skinned],
      forms: [{
        group: () => group,
        draw: (pass, which) => {
          pass.setVertexBuffer(0, vertices);
          pass.setIndexBuffer(indices, 'uint32');
          pass.drawIndexed(plainest.count, 1, plainest.first, 0, which);
        },
      }],
      flyers: () => aloft,
    },
    upload: (giants) => {
      const wanted = giants.flatMap(({ levels, ...own }, giant) => levels.map((shown) => ({ ...shown, ...own, giant }))).slice(0, GIANT_DRAWS);
      shown = wanted.map(({ level, hall, height, bones: turns }, draw) => {
        const { at, metres } = giantAloft({ bones: turns, height }, draw);
        return { level, isInHalls: hall !== null, isGreat: height === GIANT.height, ball: { middle: at, reach: metres }, isMetBy: (sees) => skinMeets(turns, height, sees) };
      });
      aloft = wanted.flatMap(({ giant, hall, bones: turns, height }, draw) => (hall === null && wanted.findIndex((other) => other.giant === giant) === draw ? [giantAloft({ bones: turns, height }, draw)] : []));
      if (wanted.length === 0) return;
      giants.forEach(({ bones: turns, levels }, giant) => {
        if (levels.length > 0) device.queue.writeBuffer(bones, giant * BONE_BYTES, turns as Float32Array<ArrayBuffer>);
      });
      wanted.forEach(({ giant, level, from, to, clip, height, hall, place: { damp, cold, aged } }, draw) => drawData.set([giant, asset.levels[level]!.plain ? 1 : 0, from, to, ...clip, ...(hall ?? [0, 0, 0]), hall ? 1 : 0, height, damp, cold, aged], draw * GIANT_DRAW_FLOATS));
      device.queue.writeBuffer(draws, 0, drawData);
    },
    draw: (pass, where, view) => {
      const sees = inPicture(view);
      const here = shown.flatMap(({ level, isInHalls, isGreat, ball: { middle, reach }, isMetBy }, draw) => (isInHalls === (where === 'halls') && sees(middle, reach) && isMetBy(sees) ? [{ ...asset.levels[level]!, draw, hasDown: isGreat && level === 0 && !isInHalls }] : []));
      if (here.length === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, air.group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      here.forEach(({ count, first, draw }) => pass.drawIndexed(count, 1, first, 0, draw));
      const downy = here.filter(({ hasDown }) => hasDown);
      if (downy.length > 0) {
        pass.setPipeline(downPipeline.now);
        pass.setIndexBuffer(down, 'uint32');
        downy.forEach(({ draw }) => pass.drawIndexed(coated.length, GIANT_DOWN.shells, 0, 0, draw * GIANT_DOWN.shells));
      }
      return here.reduce((sum, { count }) => sum + count / 3, 0) + (downy.length * GIANT_DOWN.shells * coated.length) / 3;
    },
  };
}
