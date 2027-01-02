/** @central The crystals round the tree of light on a real graphics card, without the rest of the world: the true tree, the true clusters, a floor under them and a black figure to look through. It photographs them at any level and says what each picture cost. */
import { settledMilliseconds } from '../src/engine/clock/stopwatch.ts';
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { createCrystalDrawer } from '../src/engine/gpu/crystal-drawer.ts';
import { createFarGardenDrawer } from '../src/engine/gpu/far-garden-drawer.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { crystalWgsl } from '../src/engine/gpu/shaders/crystal.wgsl.ts';
import { CRYSTALS_UNDER_ROOTS } from '../src/engine/gpu/shaders/crystal-places.wgsl.ts';
import { ROOTS_COMMON_WGSL, ROOTS_FRAME } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { createLightTreeDrawer } from '../src/engine/gpu/light-tree-drawer.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { add, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { crystalField } from '../src/engine/mesh/crystal/crystal-field.ts';
import { growFarGarden } from '../src/engine/mesh/roots/far-garden.ts';
import { growLightTree } from '../src/engine/mesh/roots/light-tree-body.ts';
import { inPicture } from '../src/engine/world/in-view.ts';
import { farFloor } from '../src/engine/world/roots/far-cave.ts';
import { FAR_LAKE } from '../src/engine/world/roots/cave-rivers.ts';
import { crystalClusters, LIGHT_TREE } from '../src/engine/world/roots/light-tree.ts';
import { ROOT_SPACE, type RootSpace } from '../src/engine/world/roots/root-space.ts';
import { wrongLight } from './crystal-light.ts';
import { bareSight } from './planet-sight.ts';

const PATCH = { side: 96, cell: 1 } as const;
const EXPOSURE = 1.5;
const UP: Vec3 = [0, 1, 0];

export interface CrystalSight {
  readonly cluster: number;
  readonly metres: number;
  readonly turn: number;
  readonly high: number;
  readonly figure?: boolean;
  readonly wall?: boolean;
  readonly frames?: number;
}

export interface CrystalPicture {
  readonly png: string;
  readonly errors: readonly string[];
  readonly copies: number;
  readonly triangles: number;
  readonly milliseconds: number;
}

const FLOOR_WGSL = `
${ROOTS_COMMON_WGSL}
struct FloorOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) kind: f32,
}
@vertex
fn floorVertex(@location(0) at: vec4f) -> FloorOut {
  return FloorOut(frame.viewProjection * vec4f(rootsWorld(at.xyz), 1.0), at.xyz, at.w);
}
@fragment
fn floorFragment(in: FloorOut) -> @location(0) vec4f {
  if (in.kind > 0.5) {
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let blades = 0.3 + 1.6 * grainAt(in.local * vec3f(1.7, 0.2, 1.7)) * grainAt(in.local * 0.3);
  let turf = vec3f(0.03, 0.085, 0.03) * blades * deepLit(in.local, vec3f(0.0, 1.0, 0.0), 1.0, UNSHADED);
  let wet = step(in.local.y, ${FAR_LAKE.level.toFixed(3)});
  return vec4f(mix(turf, vec3f(0.004, 0.02, 0.028), wet) + farShine(in.local, 0.5) * 0.25, 1.0);
}
`;

function floorPatch(): number[] {
  const [x, z] = LIGHT_TREE.at;
  const at = (column: number, row: number): number[] => {
    const [across, along] = [x + (column - PATCH.side / 2) * PATCH.cell, z + (row - PATCH.side / 2) * PATCH.cell];
    return [across, Math.max(farFloor(across, along), FAR_LAKE.level), along, 0];
  };
  return Array.from({ length: PATCH.side ** 2 }, (_, index) => {
    const [column, row] = [index % PATCH.side, Math.floor(index / PATCH.side)];
    return [at(column, row), at(column + 1, row), at(column, row + 1), at(column, row + 1), at(column + 1, row), at(column + 1, row + 1)].flat();
  }).flat();
}

function board(foot: Vec3, right: Vec3, wide: number, tall: number): number[] {
  const at = (side: number, up: number): number[] => [...add(foot, add(scale(right, side * wide), [0, up * tall, 0])), 1];
  return [at(-1, 0), at(1, 0), at(-1, 1), at(-1, 1), at(1, 0), at(1, 1)].flat();
}

const wide = (half: number): number => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);

export async function photograph({ cluster, metres, turn, high, figure = false, wall = false, frames = 1 }: CrystalSight, width: number, height: number): Promise<CrystalPicture> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message));
  const field = crystalField(crystalClusters());
  const target = field.runs[cluster]!.middle;
  const eye = add(target, [Math.sin(turn) * metres, high, Math.cos(turn) * metres]);
  const worldOf = ([x, y, z]: Vec3): Vec3 => scale(normalize([x, ROOT_SPACE.radius, z]), ROOT_SPACE.radius + y);
  const camera = worldOf(eye);
  const { frame, viewProjection } = bareSight({ camera, forward: normalize(sub(worldOf(target), camera)), up: UP, aspect: width / height, size: [width, height], seed: 7 });
  const roots = new Float32Array(ROOTS_FRAME.floats);
  const put = (name: string, values: readonly number[]): void => roots.set(values, ROOTS_FRAME.offsets[name]);
  put('up', [...UP, ROOT_SPACE.radius]);
  put('across', [1, 0, 0, 1]);
  put('inward', [0, 0, 1, 0]);
  put('eye', [...eye, 0]);
  put('being', [...add(eye, [40, 0, 0]), 0]);
  put('sunWay', [0, 1, 0, 0]);
  put('sunAcross', [1, 0, 0, 0]);
  const shade = createTreeShadeMap(device);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const visibility = VERTEX | FRAGMENT;
  const filled = (data: Float32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const blank = device.createTexture({ size: [1, 1], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
  const noise = createCloudNoise(device, 7);
  const layout = device.createBindGroupLayout({ entries: [
    ...[0, 1, 11].map((binding) => ({ binding, visibility, buffer: { type: 'uniform' as const } })),
    ...[2, 7].map((binding) => ({ binding, visibility, texture: { sampleType: 'float' as const, viewDimension: '3d' as const } })),
    { binding: 3, visibility, sampler: { type: 'filtering' } },
    { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' } },
    ...[4, 6].map((binding) => ({ binding, visibility, texture: { sampleType: 'float' as const } })),
    { binding: 12, visibility, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
    { binding: 13, visibility, sampler: { type: 'comparison' } },
  ] });
  const sampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const own = device.createBindGroup({ layout, entries: [
    { binding: 0, resource: { buffer: filled(frame, GPUBufferUsage.UNIFORM) } }, { binding: 1, resource: { buffer: filled(roots, GPUBufferUsage.UNIFORM) } }, { binding: 2, resource: noise.shape.createView() }, { binding: 3, resource: sampler },
    { binding: 4, resource: blank }, { binding: 5, resource: blank }, { binding: 6, resource: blank }, { binding: 7, resource: noise.grit.createView() }, { binding: 11, resource: { buffer: shade.lens } }, { binding: 12, resource: shade.view }, { binding: 13, resource: shade.sampler },
  ] });
  const side: Vec3 = [Math.cos(turn), 0, -Math.sin(turn)];
  const toward: Vec3 = [Math.sin(turn), 0, Math.cos(turn)];
  const behind = add(target, scale(toward, -1.6));
  const before = add(target, scale(toward, metres * 0.8));
  const corners = Float32Array.from([...floorPatch(), ...(figure ? board([behind[0], farFloor(behind[0], behind[2]), behind[2]], side, 0.3, 1.8) : []), ...(wall ? board(add(before, [0, -6, 0]), side, 9, 14) : [])]);
  const land = filled(corners, GPUBufferUsage.VERTEX);
  const module = device.createShaderModule({ code: FLOOR_WGSL });
  const floor = device.createRenderPipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), vertex: { module, entryPoint: 'floorVertex', buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }] }, fragment: { module, entryPoint: 'floorFragment', targets: [{ format: SCENE_FORMAT }] }, depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' } });
  const space = { worldOf } as RootSpace;
  const crystals = createCrystalDrawer(device, { label: 'crystals', code: crystalWgsl(CRYSTALS_UNDER_ROOTS), layout, worldOf });
  const garden = createFarGardenDrawer(device, layout, device.createBindGroupLayout({ entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } }] }), space);
  const tree = createLightTreeDrawer(device, layout, space);
  await compiled(device).catch((reason: unknown) => errors.push(String(reason)));
  crystals.fill(field);
  tree.fill(growLightTree());
  garden.fill(growFarGarden(), { rows: new Float32Array(8), dots: 0, butterflies: 0 } as never);
  const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING;
  const scene = { color: device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage }), depth: device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage }) };
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const into = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const planes = inPicture({ viewProjection });
  let [copies, triangles, milliseconds] = [0, 0, 0];
  for (let shot = 0; shot < frames; shot++) {
    const encoder = device.createCommandEncoder();
    copies = 0;
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: scene.color.createView(), clearValue: [0.004, 0.02, 0.03, 1], loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    pass.setBindGroup(0, own);
    pass.setPipeline(floor);
    pass.setVertexBuffer(0, land);
    pass.draw(corners.length / 4);
    garden.draw(pass, eye, []);
    tree.draw(pass, eye, []);
    triangles = crystals.drawSmall(pass, { eye, viewProjection, sees: planes });
    pass.end();
    device.queue.submit([encoder.finish()]);
    await device.queue.onSubmittedWorkDone();
    milliseconds = await settledMilliseconds(() => {
      const second = device.createCommandEncoder();
      second.copyTextureToTexture = (...given) => {
        copies += 1;
        GPUCommandEncoder.prototype.copyTextureToTexture.apply(second, given);
      };
      triangles += crystals.drawLarge(second, scene, undefined, own);
      if (shot === frames - 1) second.copyTextureToBuffer({ texture: scene.color }, { buffer: into, bytesPerRow }, [width, height]);
      device.queue.submit([second.finish()]);
    }, () => device.queue.onSubmittedWorkDone());
  }
  await into.mapAsync(GPUMapMode.READ);
  const halves = new Uint16Array(into.getMappedRange());
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d')!;
  const picture = pen.createImageData(width, height);
  for (let pixel = 0; pixel < width * height; pixel++) {
    const from = (Math.floor(pixel / width) * bytesPerRow) / 2 + (pixel % width) * 4;
    picture.data.set([...[0, 1, 2].map((channel) => 255 * (1 - Math.exp(-wide(halves[from + channel]!) * EXPOSURE)) ** (1 / 2.2)), 255], pixel * 4);
  }
  pen.putImageData(picture, 0, 0);
  return { png: canvas.toDataURL('image/png'), errors, copies, triangles, milliseconds };
}

declare global {
  interface Window {
    crystalStage?: { readonly photograph: typeof photograph; readonly wrongLight: typeof wrongLight };
  }
}

window.crystalStage = { photograph, wrongLight };
