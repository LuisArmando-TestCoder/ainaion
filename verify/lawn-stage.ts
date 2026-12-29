/** @central A patch of the grass of the rift, on a real graphics card and without the rest of the world: the sown tufts with their little flowers and the turf under them, deep in the gorge where only the mist lights it, and up on its rim in the sun. */
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { lawnDrawn } from '../src/engine/gpu/lawn-stages.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createRootFlowers } from '../src/engine/gpu/root-flowers.ts';
import { DEPTH_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { RIFT_FLOWERS_WGSL } from '../src/engine/gpu/shaders/root-flower.wgsl.ts';
import { ROOTS_FRAME, ROOTS_GRASS_WGSL } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { createWindTexture } from '../src/engine/gpu/wind-texture.ts';
import { add, distanceBetween, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { plotsOf, ROOT_TUFT_FLOATS, sowTile } from '../src/engine/mesh/roots/root-tufts.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';
import { ROOT_SPACE } from '../src/engine/world/roots/root-space.ts';
import { anchorAt, WIND_CELL_FLOATS, WIND_FLOATS } from '../src/engine/world/wind-params.ts';
import { bareSight } from './planet-sight.ts';

const PATCH = { side: 32, swells: 0.7 } as const;
const EXPOSURE = { gorge: 1.7, rim: 0.32 } as const;
const UP: Vec3 = [0, 1, 0];
const NEAREST = lawnDrawn(1, 0);
const FORMAT = 'rgba16float';

export interface LawnSight {
  readonly place: keyof typeof EXPOSURE;
  readonly metresUp: number;
  readonly turn: number;
  readonly pitch: number;
}

const GROUND_WGSL = `
struct GroundOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
}
@vertex
fn groundVertex(@location(0) at: vec3f) -> GroundOut {
  return GroundOut(frame.viewProjection * vec4f(rootsWorld(at), 1.0), at);
}
@fragment
fn groundFragment(in: GroundOut) -> @location(0) vec4f {
  let n = vec3f(0.0, 1.0, 0.0);
  let speckle = grainAt(in.local * 0.9) * 0.5 + grainAt(in.local.zxy * 2.7 + 0.2) * 0.5;
  let turf = turfAt(in.local, 1.0, speckle) * lawnTone(lawnLie(in.local.xz, lawnLitFrom(in.local)).shade);
  return vec4f(turf * (litByMist(n, 0.9) + litFromAbove(n, in.local, 0.9, sunAt(in.local))) * 1.15, 1.0);
}
`;

function patchAround([x, , z]: Vec3, height: number): Float32Array<ArrayBuffer> {
  const at = (column: number, row: number): Vec3 => {
    const [across, along] = [x + column - PATCH.side / 2, z + row - PATCH.side / 2];
    return [across, height + PATCH.swells * (Math.sin(across * 0.3) + Math.cos(along * 0.23)), along];
  };
  const squares = Array.from({ length: PATCH.side ** 2 }, (_, index) => [index % PATCH.side, Math.floor(index / PATCH.side)] as const);
  return Float32Array.from(squares.flatMap(([column, row]) => [at(column, row), at(column + 1, row), at(column, row + 1), at(column, row + 1), at(column + 1, row), at(column + 1, row + 1)].flat()));
}

const wide = (half: number): number => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);

export async function photograph({ place, metresUp, turn, pitch }: LawnSight, width: number, height: number): Promise<{ readonly png: string; readonly bald: number; readonly points: number; readonly errors: readonly string[] }> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message));
  const { points: way } = planRoots().way;
  const middle = way[Math.floor(way.length * 0.3)]!.at;
  const stand: Vec3 = place === 'rim' ? [220, GORGE.rim, 100] : [middle[0], middle[1], middle[2]];
  const corners = patchAround(stand, stand[1]);
  const count = corners.length / 3;
  const { sown: tufts, plots } = plotsOf(sowTile({ corners, triangles: Uint32Array.from({ length: count }, (_, index) => index), levelAt: () => 1, rooms: [], clue: [0, 1e4, 0], grassUntil: Infinity }, { first: 0, count }));
  const ground = PATCH.swells * (Math.sin(stand[0] * 0.3) + Math.cos(stand[2] * 0.23));
  const eye = add(stand, [0, ground + metresUp, 0]);
  const ahead: Vec3 = normalize([Math.sin(turn), Math.tan(pitch), Math.cos(turn)]);
  const worldOf = ([x, y, z]: Vec3): Vec3 => scale(normalize([x, ROOT_SPACE.radius, z]), ROOT_SPACE.radius + y);
  const camera = worldOf(eye);
  const { frame } = bareSight({ camera, forward: normalize(sub(worldOf(add(eye, ahead)), camera)), up: UP, aspect: width / height, size: [width, height], seed: 7 });
  const anchor = anchorAt(UP);
  frame.set([...anchor.centre, 3], FRAME.offsets.windCentre);
  frame.set([...anchor.east, 0], FRAME.offsets.windEast);
  const roots = new Float32Array(ROOTS_FRAME.floats);
  const put = (name: string, values: readonly number[]): void => roots.set(values, ROOTS_FRAME.offsets[name]);
  const sun = normalize([0.6, 0.7, 0.4]);
  put('up', [...UP, ROOT_SPACE.radius]);
  put('across', [1, 0, 0, 1]);
  put('inward', [0, 0, 1, 1]);
  put('eye', [...eye, 0]);
  put('being', [...add(eye, [40, 0, 0]), 0]);
  put('sunWay', [...sun, 0]);
  put('sunAcross', [...normalize([-sun[1], sun[0], 0]), 0]);
  put('sunlight', place === 'rim' ? [18, 16, 13, 1] : [0, 0, 0, 0]);
  put('skyFill', [0.3, 0.36, 0.5, 0]);
  const wind = createWindTexture(device);
  wind.write(new Float32Array(WIND_FLOATS).map((_, index) => (index % WIND_CELL_FLOATS === 0 ? 3 : 0)));
  const shade = createTreeShadeMap(device);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const visibility = VERTEX | FRAGMENT;
  const uniform = (data: Float32Array<ArrayBuffer>): GPUBuffer => {
    const buffer = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const blank = device.createTexture({ size: [1, 1], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
  const layout = device.createBindGroupLayout({ entries: [
    ...[0, 1, 11].map((binding) => ({ binding, visibility, buffer: { type: 'uniform' as const } })),
    { binding: 2, visibility, texture: { sampleType: 'float', viewDimension: '3d' } },
    { binding: 3, visibility, sampler: { type: 'filtering' } },
    { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' } },
    ...[4, 6].map((binding) => ({ binding, visibility, texture: { sampleType: 'float' as const } })),
    { binding: 12, visibility, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
    { binding: 13, visibility, sampler: { type: 'comparison' } },
  ] });
  const sampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const own = device.createBindGroup({ layout, entries: [
    { binding: 0, resource: { buffer: uniform(frame) } }, { binding: 1, resource: { buffer: uniform(roots) } }, { binding: 2, resource: createCloudNoise(device, 7).shape.createView() }, { binding: 3, resource: sampler },
    { binding: 4, resource: blank }, { binding: 5, resource: wind.view }, { binding: 6, resource: blank }, { binding: 11, resource: { buffer: shade.lens } }, { binding: 12, resource: shade.view }, { binding: 13, resource: shade.sampler },
  ] });
  const tuftLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } }] });
  const stored = device.createBuffer({ size: tufts.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(stored, 0, tufts);
  const land = device.createBuffer({ size: corners.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(land, 0, corners);
  const module = device.createShaderModule({ code: ROOTS_GRASS_WGSL + GROUND_WGSL });
  const painted = (vertex: string, fragment: string, buffers: GPUVertexBufferLayout[], constants: Record<string, number> = {}): GPURenderPipeline => device.createRenderPipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [layout, tuftLayout] }), vertex: { module, entryPoint: vertex, buffers, constants }, fragment: { module, entryPoint: fragment, targets: [{ format: FORMAT }] }, primitive: { cullMode: 'none' }, depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' } });
  const bare = painted('groundVertex', 'groundFragment', [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }]);
  const grass = painted('grassVertex', 'grassFragment', [], { LAWN_SEGMENTS: NEAREST.segments });
  const flowers = createRootFlowers(device, RIFT_FLOWERS_WGSL, [layout, tuftLayout]);
  await compiled(device);
  const color = device.createTexture({ size: [width, height], format: FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT });
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const shoot = async (isGrown: boolean): Promise<Uint16Array> => {
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), clearValue: [0, 0, 0, 1], loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    pass.setBindGroup(0, own);
    pass.setBindGroup(1, device.createBindGroup({ layout: tuftLayout, entries: [{ binding: 0, resource: { buffer: stored } }] }));
    pass.setPipeline(bare);
    pass.setVertexBuffer(0, land);
    pass.draw(count);
    if (isGrown) {
      pass.setPipeline(grass);
      pass.draw(NEAREST.corners, tufts.length / ROOT_TUFT_FLOATS);
      flowers.draw(pass, plots.map((plot) => ({ ...plot, metres: distanceBetween(plot.centre, eye) - plot.radius })));
    }
    pass.end();
    const into = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    encoder.copyTextureToBuffer({ texture: color }, { buffer: into, bytesPerRow }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await into.mapAsync(GPUMapMode.READ);
    return new Uint16Array(into.getMappedRange().slice(0));
  };
  const [grown, floor] = [await shoot(true), await shoot(false)];
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d')!;
  const picture = pen.createImageData(width, height);
  const counted = { land: 0, bald: 0 };
  for (let pixel = 0; pixel < width * height; pixel++) {
    const from = (Math.floor(pixel / width) * bytesPerRow) / 2 + (pixel % width) * 4;
    const channels = [0, 1, 2].map((channel) => grown[from + channel]!);
    if (Math.floor(pixel / width) > height / 2) {
      counted.land++;
      if (channels.every((value, channel) => value === floor[from + channel])) counted.bald++;
    }
    picture.data.set([...channels.map((value) => 255 * (1 - Math.exp(-wide(value) * EXPOSURE[place])) ** (1 / 2.2)), 255], pixel * 4);
  }
  pen.putImageData(picture, 0, 0);
  return { png: canvas.toDataURL('image/png'), bald: counted.bald / counted.land, points: (tufts.length / ROOT_TUFT_FLOATS) * NEAREST.corners, errors };
}

declare global {
  interface Window {
    lawnStage?: { readonly photograph: typeof photograph };
  }
}

window.lawnStage = { photograph };
