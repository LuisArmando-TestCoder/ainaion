/** @central Draws what swims and drifts above the air. The meteorites come first and are laid straight into the space layer. Then the space whales, in two steps: first the skin alone, hung on this moment's bones and see-through where it dissolves. Then one box of gas per whale, farthest first, which marches through the nebula and lays the skin inside it at its own depth. The result is a layer of light and cover that the composite sets among the stars. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';
import type { Vec3 } from '../math/vec3.ts';
import type { FrameView } from './view.ts';
import { seenBy } from '../world/in-view.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { farthestFirst, NEBULA, packSparks, packWhale, SPARK_FLOATS, TWILIGHT_SHINE, whaleAt, type Whale, WHALE_FLOATS, WHALES } from '../world/space-whale.ts';
import { WHALE_BONES, WHALE_THREADS, WHALE_VERTEX_BYTES, type WhaleAsset } from '../world/whale-rig.ts';
import { packSwum, swumBones } from '../world/whale-swim.ts';
import { boneThreads } from './bone-threads.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { decodedTexture, plainTexture } from './picture-texture.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { spaceWhaleWgsl } from './shaders/space-whale.wgsl.ts';
import { whaleNebulaWgsl } from './shaders/whale-nebula.wgsl.ts';
import { createMeteoritePass, type StruckRocks } from './meteorite-pass.ts';
import type { SilhouetteKind } from './sun-rays-pass.ts';
import { whaleSilhouetteWgsl } from './shaders/silhouettes.wgsl.ts';
import { createWhaleFluid } from './whale-fluid.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface SpaceWhalePass {
  readonly silhouettes: SilhouetteKind;
  readonly upload: (seconds: number, eye: Vec3) => void;
  readonly strike: (struck: StruckRocks) => void;
  readonly stir: (encoder: GPUCommandEncoder, seconds: number) => void;
  readonly settle: (seconds: number) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Pick<FrameView, 'camera' | 'viewProjection' | 'seconds'>, scene: SceneTargets, layer: GPUTexture, region?: ScreenRegion) => void;
  readonly depthFor: (scene: SceneTargets) => GPUTexture;
  readonly forget: (scene: SceneTargets) => void;
}

interface Skin {
  readonly color: GPUTexture;
  readonly depth: GPUTexture;
  readonly group: GPUBindGroup;
}

const FARTHEST_GAS = Math.hypot(...NEBULA.least.map((least, axis) => Math.max(-least, NEBULA.most[axis]!)));
const BOX_VERTICES = 36;
const PICTURE_SIZES = 5;
const PLAIN_SKIN = [58, 30, 92, 255];
const WHALE_VERTEX: GPUVertexAttribute[] = [
  { shaderLocation: 0, offset: 0, format: 'snorm16x4' },
  { shaderLocation: 1, offset: 8, format: 'snorm8x4' },
  { shaderLocation: 2, offset: 12, format: 'unorm16x2' },
  { shaderLocation: 3, offset: 16, format: 'uint8x4' },
  { shaderLocation: 4, offset: 20, format: 'unorm8x4' },
];
const OVER: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };

export function createSpaceWhalePass(device: GPUDevice, world: WorldResources, noise: CloudNoise, plan: PlanetPlan, whale: WhaleAsset, herd: readonly Whale[]): SpaceWhalePass {
  const fluid = createWhaleFluid(device, whale.bones, herd);
  const meteorites = createMeteoritePass(device, world, plan);
  const label = 'space whales';
  const filled = (data: Float32Array | Uint16Array | Uint8Array, usage: GPUBufferUsageFlags): GPUBuffer => {
    const padded = new Uint8Array(Math.ceil(data.byteLength / 4) * 4);
    padded.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    const buffer = device.createBuffer({ label, size: padded.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, padded);
    return buffer;
  };
  const poses = new Float32Array(WHALES.length * WHALE_FLOATS);
  const swum = new Float32Array(WHALES.length * WHALE_BONES * DUAL_QUATERNION_FLOATS);
  const vertices = filled(whale.vertices, GPUBufferUsage.VERTEX);
  const bones = filled(swum, GPUBufferUsage.STORAGE);
  const indices = filled(whale.indices, GPUBufferUsage.INDEX);
  const threads = filled(boneThreads(whale.bones, whale.vertices, WHALE_THREADS), GPUBufferUsage.UNIFORM);
  const uniform = filled(poses, GPUBufferUsage.UNIFORM);
  const lit = new Float32Array(TWILIGHT_SHINE.sparks * SPARK_FLOATS);
  const sparks = filled(lit, GPUBufferUsage.UNIFORM);
  const visibility = GPUShaderStage.FRAGMENT;
  const whaleLayout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | visibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 2, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 3, visibility, sampler: { type: 'filtering' } },
      { binding: 4, visibility: GPUShaderStage.VERTEX | visibility, buffer: { type: 'read-only-storage' } },
      { binding: 5, visibility, texture: { sampleType: 'float' } },
      { binding: 6, visibility, sampler: { type: 'filtering' } },
    ],
  });
  const grainLayout = device.createBindGroupLayout({
    label: 'whale grain',
    entries: [
      { binding: 0, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 1, visibility, sampler: { type: 'filtering' } },
      { binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
    ],
  });
  const grain = device.createBindGroup({ label: 'whale grain', layout: grainLayout, entries: [noise.grit.createView(), gritSampler(device), { buffer: threads }].map((resource, binding) => ({ binding, resource })) });
  const seenLayout = device.createBindGroupLayout({
    label: 'whale nebula',
    entries: [
      { binding: 0, visibility, texture: { sampleType: 'depth' } },
      { binding: 1, visibility, texture: { sampleType: 'float' } },
      { binding: 2, visibility, texture: { sampleType: 'depth' } },
      { binding: 3, visibility, buffer: { type: 'uniform' } },
    ],
  });
  const sampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const skinSampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 4 });
  const whalesWith = (picture: GPUTexture): GPUBindGroup =>
    device.createBindGroup({
      label,
      layout: whaleLayout,
      entries: [
        { binding: 0, resource: { buffer: uniform } },
        { binding: 1, resource: noise.shape.createView() },
        { binding: 2, resource: noise.detail.createView() },
        { binding: 3, resource: sampler },
        { binding: 4, resource: { buffer: bones } },
        { binding: 5, resource: picture.createView() },
        { binding: 6, resource: skinSampler },
      ],
    });
  let whales = whalesWith(plainTexture(device, 'rgba8unorm-srgb', PLAIN_SKIN));
  void decodedTexture(device, 'rgba8unorm-srgb', whale.colour, PICTURE_SIZES).then((picture) => {
    whales = whalesWith(picture);
  });
  const vertexLayout: GPUVertexBufferLayout = { arrayStride: WHALE_VERTEX_BYTES, attributes: WHALE_VERTEX };
  const skinModule = shaderOf(device, { label, code: spaceWhaleWgsl(plan) });
  const skinPipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, whaleLayout, grainLayout] }),
    vertex: { module: skinModule, entryPoint: 'whaleVertex', buffers: [vertexLayout] },
    fragment: { module: skinModule, entryPoint: 'whaleFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const gasModule = shaderOf(device, { label: 'whale nebula', code: whaleNebulaWgsl(plan) });
  const gasPipeline = renderPipeline(device, {
    label: 'whale nebula',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, whaleLayout, seenLayout, fluid.layout] }),
    vertex: { module: gasModule, entryPoint: 'gasVertex' },
    fragment: { module: gasModule, entryPoint: 'gasFragment', targets: [{ format: SCENE_FORMAT, blend: { color: OVER, alpha: OVER } }] },
    primitive: { topology: 'triangle-list', cullMode: 'front' },
  });
  let order: readonly number[] = WHALES.map((_, index) => index);
  let placed: readonly { readonly at: Vec3; readonly reach: number }[] = [];
  const skins = new Map<SceneTargets, Skin>();
  const skinFor = (scene: SceneTargets): Skin => {
    const kept = skins.get(scene);
    if (kept) return kept;
    const target = (format: GPUTextureFormat): GPUTexture => device.createTexture({ label: 'whale skin', size: [scene.color.width, scene.color.height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
    const [color, depth] = [target(SCENE_FORMAT), target(DEPTH_FORMAT)];
    const group = device.createBindGroup({ label: 'whale nebula', layout: seenLayout, entries: [...[scene.depth, color, depth].map((texture, binding) => ({ binding, resource: texture.createView() })), { binding: 3, resource: { buffer: sparks } }] });
    const skin = { color, depth, group };
    skins.set(scene, skin);
    return skin;
  };
  const drawSkin = (encoder: GPUCommandEncoder, skin: Skin, shown: readonly number[], region?: ScreenRegion): void => {
    const pass = encoder.beginRenderPass({
      label,
      colorAttachments: [{ view: skin.color.createView(), loadOp: 'load', storeOp: 'store' }],
      depthStencilAttachment: { view: skin.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
    });
    confine(pass, region, skin.color);
    pass.setPipeline(skinPipeline.now);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(1, whales);
    pass.setBindGroup(2, grain);
    pass.setVertexBuffer(0, vertices);
    pass.setIndexBuffer(indices, 'uint16');
    shown.forEach((slot) => pass.drawIndexed(whale.indices.length, 1, 0, 0, slot));
    pass.end();
  };
  const drawGas = (encoder: GPUCommandEncoder, skin: Skin, layer: GPUTexture, shown: readonly number[], region?: ScreenRegion): void => {
    const pass = encoder.beginRenderPass({ label: 'whale nebula', colorAttachments: [{ view: layer.createView(), loadOp: 'load', storeOp: 'store' }] });
    confine(pass, region, layer);
    pass.setPipeline(gasPipeline.now);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(1, whales);
    pass.setBindGroup(2, skin.group);
    shown.forEach((slot) => {
      pass.setBindGroup(3, fluid.gasOf(order[slot]!));
      pass.draw(BOX_VERTICES, 1, 0, slot);
    });
    pass.end();
  };
  return {
    silhouettes: {
      part: 'whales',
      code: whaleSilhouetteWgsl(plan),
      layout: whaleLayout,
      buffers: [vertexLayout],
      forms: [{
        group: () => whales,
        draw: (pass, slot) => {
          pass.setVertexBuffer(0, vertices);
          pass.setIndexBuffer(indices, 'uint16');
          pass.drawIndexed(whale.indices.length, 1, 0, 0, slot);
        },
      }],
      flyers: (_, seconds) => order.map((index, which) => ({ ...whaleAt(herd[index]!, seconds), metres: herd[index]!.lengthMetres, grain: herd[index]!.tint, haze: 0, lands: false, share: 1, which })),
    },
    strike: meteorites.upload,
    upload: (seconds, eye) => {
      order = farthestFirst(herd, seconds, eye);
      placed = order.map((index) => ({ at: whaleAt(herd[index]!, seconds).at, reach: herd[index]!.lengthMetres * FARTHEST_GAS }));
      order.forEach((index, slot) => {
        packWhale(herd, index, seconds, poses, slot);
        packSwum(swumBones(herd[index]!, whale.bones, seconds), whale.bones, swum, slot * WHALE_BONES * DUAL_QUATERNION_FLOATS);
      });
      packSparks(seconds, lit);
      device.queue.writeBuffer(sparks, 0, lit);
      device.queue.writeBuffer(uniform, 0, poses);
      device.queue.writeBuffer(bones, 0, swum);
    },
    stir: fluid.step,
    settle: fluid.settle,
    draw: (encoder, view, scene, layer, region) => {
      const sees = seenBy(view);
      const shown = placed.flatMap(({ at, reach }, slot) => (sees(at, reach) ? [slot] : []));
      const skin = skinFor(scene);
      meteorites.draw(encoder, view, scene, skin, region);
      encoder.copyTextureToTexture({ texture: skin.color }, { texture: layer }, [layer.width, layer.height]);
      if (shown.length === 0) return;
      drawSkin(encoder, skin, shown, region);
      drawGas(encoder, skin, layer, shown, region);
    },
    depthFor: (scene) => skinFor(scene).depth,
    forget: (scene) => {
      const skin = skins.get(scene);
      if (!skin) return;
      skin.color.destroy();
      skin.depth.destroy();
      skins.delete(scene);
    },
  };
}
