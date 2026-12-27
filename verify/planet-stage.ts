/** @central The bare ground of any planet, on a real graphics card, without the rest of the world: `standOn` bakes it round the eyes, `measureTiles` compares what the shaders read there with what the being walks on, and `photograph` draws it. */
import { bareSight } from './planet-sight.ts';
import { cubeSphereWgsl, terrainFieldWgsl } from '../src/engine/gpu/shaders/terrain-field.wgsl.ts';
import { commonWgsl } from '../src/engine/gpu/shaders/common.wgsl.ts';
import { GRAIN_BINDINGS, heavensWgsl, LUT_BINDINGS_WGSL } from '../src/engine/gpu/shaders/heavens.wgsl.ts';
import { SCREEN_WGSL } from '../src/engine/gpu/shaders/screen.wgsl.ts';
import { EVENING_SKY_WGSL } from '../src/engine/world/evening-sky.ts';
import { createCloudShellPatiently } from '../src/engine/gpu/cloudscape.ts';
import { cloudscapeFarWgsl } from '../src/engine/gpu/shaders/cloudscape.wgsl.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { createAtmosphereLuts } from '../src/engine/gpu/atmosphere-luts.ts';
import { CASTER_FLOATS } from '../src/engine/gpu/casters.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createHyperdrivePass } from '../src/engine/gpu/hyperdrive-pass.ts';
import { createPassingShadeMaps } from '../src/engine/gpu/passing-shade.ts';
import { createSandPass } from '../src/engine/gpu/sand-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { createTerrainPass } from '../src/engine/gpu/terrain-pass.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { createWindTexture } from '../src/engine/gpu/wind-texture.ts';
import { createWorldResources } from '../src/engine/gpu/world-resources.ts';
import { add, normalize, scale, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { GIANT_PRINT_FLOATS } from '../src/engine/world/giant-print.ts';
import { createGroundMap } from '../src/engine/world/ground-map.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { worldWgsl } from '../src/engine/world/world.wgsl.ts';
import type { PlanetSky } from '../src/engine/world/planet-sky.ts';
import { RIFT_FRAME, wayTo } from '../src/engine/world/roots/salar.ts';
import { ALONG_THE_FLAT, LARGE, ON_THE_FLAT } from '../tests/support/large-planet.ts';
import { COMPARED } from './compared-planets.ts';

const SEED = 7;
const SAMPLES = 4096;
const CLOSE_METRES = 45;
const EXPOSURE = 0.2;

const PLANETS = { large: buildPlanet(SEED, COMPARED.large), voluna: buildPlanet(SEED, COMPARED.voluna) } as const;
type Stood = keyof typeof PLANETS;

export interface Sight {
  readonly on: Stood;
  readonly from: Vec3;
  readonly metresUp: number;
  readonly toward: Vec3;
  readonly pitch: number;
}

const beside = (metres: number): Vec3 => normalize(add(ON_THE_FLAT, scale(ALONG_THE_FLAT, metres / LARGE.shape.radius)));

export const SIGHTS: Readonly<Record<string, Sight>> = {
  'beside the opening': { on: 'large', from: beside(-150), metresUp: 14, toward: ALONG_THE_FLAT, pitch: -0.16 },
  'open land': { on: 'large', from: beside(1500), metresUp: 2, toward: ALONG_THE_FLAT, pitch: -0.05 },
  'from a hill': { on: 'large', from: normalize([0.2, 0.9, 0.35]), metresUp: 60, toward: [1, 0.1, -0.2], pitch: -0.15 },
  'far above': { on: 'large', from: beside(0), metresUp: 6000, toward: ALONG_THE_FLAT, pitch: -1.2 },
  'the coast of voluna': { on: 'voluna', from: wayTo(RIFT_FRAME, 1500, -60), metresUp: 14, toward: [-1, 0, 0.35], pitch: -0.2 },
  'the hills of voluna': { on: 'voluna', from: wayTo(RIFT_FRAME, -2600, 400), metresUp: 30, toward: [-1, 0, 0.35], pitch: -0.1 },
};

const eyeOf = ({ on, from, metresUp }: Sight): Vec3 => scale(from, surfaceRadius(PLANETS[on], from) + metresUp);

async function setTheStage(on: Stood) {
  const planet = PLANETS[on];
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize } });
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message));
  const world = createWorldResources(device, planet, FRAME.floats * 4, createAtmosphereLuts(device), [createSandPass(device)], createWindTexture(device), createTreeShadeMap(device), createPassingShadeMaps(device), createGroundMap([], []).texels);
  const terrain = createTerrainPass(device, world, planet);
  device.queue.writeBuffer(world.casters, 0, new Float32Array(CASTER_FLOATS));
  await compiled(device);
  return { device, world, terrain, errors };
}

type Stage = Awaited<ReturnType<typeof setTheStage>>;
const stages = new Map<Stood, Promise<Stage>>();
const standOn = (on: Stood): Promise<Stage> => {
  const stage = stages.get(on) ?? setTheStage(on);
  stages.set(on, stage);
  return stage;
};

async function readBack(device: GPUDevice, size: number, copy: (encoder: GPUCommandEncoder, into: GPUBuffer) => void): Promise<ArrayBuffer> {
  const into = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const encoder = device.createCommandEncoder();
  copy(encoder, into);
  device.queue.submit([encoder.finish()]);
  await into.mapAsync(GPUMapMode.READ);
  return into.getMappedRange().slice(0);
}

export async function measureTiles(name: string): Promise<{ readonly close: number; readonly farthest: number; readonly tiles: number }> {
  const sight = SIGHTS[name]!;
  const planet = PLANETS[sight.on];
  const { recipe } = planet;
  const { device, world } = await standOn(sight.on);
  world.ground.attend(scale(sight.from, surfaceRadius(planet, sight.from) + 2));
  const dice = createRng(SEED);
  const spread = (reach: number): Vec3 => normalize(add(sight.from, scale([dice() - 0.5, dice() - 0.5, dice() - 0.5], reach)));
  const directions = Array.from({ length: SAMPLES }, (_, index) => spread(index % 2 === 0 ? CLOSE_METRES / recipe.shape.radius : 3));
  const points = device.createBuffer({ size: SAMPLES * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const read = device.createBuffer({ size: SAMPLES * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  device.queue.writeBuffer(points, 0, new Float32Array(directions.flatMap((direction) => [...direction, 0])));
  const layout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }] });
  const module = device.createShaderModule({ code: `${worldWgsl(recipe)}
${cubeSphereWgsl(recipe.shape)}
@group(0) @binding(1) var<storage, read> heights: array<f32>;
${terrainFieldWgsl(planet)}
@group(1) @binding(0) var<storage, read> points: array<vec4f>;
@group(1) @binding(1) var<storage, read_write> results: array<f32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  results[id.x] = terrainHeight(points[id.x].xyz);
}` });
  const pipeline = await device.createComputePipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }), compute: { module, entryPoint: 'main' } });
  const heights = new Float32Array(await readBack(device, SAMPLES * 4, (encoder, into) => {
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(1, device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: points } }, { binding: 1, resource: { buffer: read } }] }));
    pass.dispatchWorkgroups(SAMPLES / 64);
    pass.end();
    encoder.copyBufferToBuffer(read, 0, into, 0, SAMPLES * 4);
  }));
  const apart = directions.map((direction, index) => Math.abs(heights[index]! - (surfaceRadius(planet, direction) - recipe.shape.radius)));
  const most = (parity: number): number => apart.reduce((sofar, metres, index) => (index % 2 === parity ? Math.max(sofar, metres) : sofar), 0);
  return { close: most(0), farthest: most(1), tiles: world.ground.pieces().length };
}

const wide = (half: number): number => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);
const shown = (light: number): number => 255 * (1 - Math.exp(-light * EXPOSURE)) ** (1 / 2.2);

export async function photograph(name: string, width: number, height: number): Promise<{ readonly png: string; readonly triangles: number; readonly drawn: number; readonly errors: readonly string[] }> {
  const sight = SIGHTS[name]!;
  const { device, world, terrain, errors } = await standOn(sight.on);
  const camera = eyeOf(sight);
  const forward = normalize(add(normalize(tangentPart(sight.toward, sight.from)), scale(sight.from, Math.tan(sight.pitch))));
  const { frame, viewProjection } = bareSight({ camera, forward, up: sight.from, aspect: width / height, size: [width, height], seed: SEED });
  device.queue.writeBuffer(world.frame, 0, frame);
  const color = device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT });
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  let drawn = { chunks: 0, triangles: 0 };
  const halves = new Uint16Array(await readBack(device, bytesPerRow * height, (encoder, into) => {
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), clearValue: [1.1, 1.7, 2.6, 1], loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' } });
    drawn = terrain.draw(pass, camera, viewProjection, new Float32Array(GIANT_PRINT_FLOATS));
    pass.end();
    encoder.copyTextureToBuffer({ texture: color }, { buffer: into, bytesPerRow }, [width, height]);
  }));
  return { png: pictureOf(halves, bytesPerRow, width, height), triangles: drawn.triangles, drawn: drawn.chunks, errors };
}

const brightestOf = (halves: Uint16Array): number => halves.reduce((most, half, index) => (index % 4 === 3 ? most : Math.max(most, wide(half))), 0);

function edgeRowsOf(halves: Uint16Array, bytesPerRow: number, width: number, height: number): number {
  const brightest = brightestOf(halves);
  const widths = Array.from({ length: width }, (_, column) => {
    const lights = Array.from({ length: height }, (_, row) => wide(halves[(row * bytesPerRow) / 2 + column * 4 + 1]!));
    const most = Math.max(...lights);
    const inside = lights.findIndex((light) => light > most * 0.7);
    const outside = lights.findLastIndex((light, row) => row < inside && light < most * 0.2);
    return most > brightest / 4 ? inside - outside : 0;
  }).filter((rows) => rows > 0).sort((one, other) => one - other);
  return widths[Math.floor(widths.length / 2)] ?? Infinity;
}

function pictureOf(halves: Uint16Array, bytesPerRow: number, width: number, height: number): string {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d')!;
  const picture = pen.createImageData(width, height);
  for (let at = 0; at < width * height; at++) {
    const from = (Math.floor(at / width) * bytesPerRow) / 2 + (at % width) * 4;
    picture.data.set([shown(wide(halves[from]!)), shown(wide(halves[from + 1]!)), shown(wide(halves[from + 2]!)), 255], at * 4);
  }
  pen.putImageData(picture, 0, 0);
  return canvas.toDataURL('image/png');
}

const THINGS_ALOFT = {
  giant: ({ globe }: PlanetSky): Vec3 => globe.toward,
  hole: ({ hole }: PlanetSky): Vec3 => hole.toward,
} as const;

interface SkyPhoto {
  readonly png: string;
  readonly brightest: number;
  readonly edgeRows: number;
  readonly errors: readonly string[];
}

interface InFront {
  readonly wgsl: string;
  readonly over: string;
  readonly entries: readonly GPUBindGroupEntry[];
}

const NOTHING_IN_FRONT: InFront = { wgsl: '', over: 'behind', entries: [] };

async function photographSky(on: Stood, forward: Vec3, narrowed: number, [width, height]: readonly [number, number], inFrontOn: (device: GPUDevice, sun: Vec3) => Promise<InFront>): Promise<SkyPhoto> {
  const planet = PLANETS[on];
  const { device, errors } = await standOn(on);
  const up = RIFT_FRAME.up;
  const camera = scale(up, surfaceRadius(planet, up) + 2);
  const { frame } = bareSight({ camera, forward, up, aspect: width / height, size: [width, height], seed: SEED });
  const buffer = device.createBuffer({ size: frame.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, frame);
  const sunAt = FRAME.offsets.sun;
  const { wgsl, over, entries } = await inFrontOn(device, [frame[sunAt]!, frame[sunAt + 1]!, frame[sunAt + 2]!]);
  const module = device.createShaderModule({ code: `${commonWgsl(planet)}
${LUT_BINDINGS_WGSL}
${EVENING_SKY_WGSL}
${SCREEN_WGSL}
${heavensWgsl(planet)}
${wgsl}
@fragment
fn heavensFragment(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let ndc = vec2f(clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - clip.y / frame.screen.y * 2.0) / ${narrowed.toFixed(3)};
  let origin = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - origin);
  let seen = farthestLight(origin, direction, frame.sun.xyz, pixelSpread(origin), 1.0, clip.xy);
  let behind = seen.light + seen.faint;
  return vec4f(${over}, 1.0);
}` });
  const pipeline = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module, entryPoint: 'vertexMain' }, fragment: { module, entryPoint: 'heavensFragment', targets: [{ format: SCENE_FORMAT }] } });
  const luts = createAtmosphereLuts(device);
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer } },
      { binding: 2, resource: luts.transmittance.createView() },
      { binding: 4, resource: luts.sampler },
      { binding: GRAIN_BINDINGS.grain, resource: createCloudNoise(device, SEED).shape.createView() },
      { binding: GRAIN_BINDINGS.sampler, resource: device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' }) },
      ...entries,
    ],
  });
  const color = device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const halves = new Uint16Array(await readBack(device, bytesPerRow * height, (encoder, into) => {
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    encoder.copyTextureToBuffer({ texture: color }, { buffer: into, bytesPerRow }, [width, height]);
  }));
  return { png: pictureOf(halves, bytesPerRow, width, height), brightest: brightestOf(halves), edgeRows: edgeRowsOf(halves, bytesPerRow, width, height), errors };
}

export function photographHeavens(on: Stood, thing: keyof typeof THINGS_ALOFT, narrowed: number, width: number, height: number): Promise<SkyPhoto> {
  const { sky } = PLANETS[on].recipe;
  if (!sky) throw new Error(`${on} has no sky of its own`);
  return photographSky(on, normalize(THINGS_ALOFT[thing](sky)), narrowed, [width, height], async () => NOTHING_IN_FRONT);
}

const FAR_CLOUDS = { group: 0, shell: 20, sampler: 21 } as const;

export function photographFarClouds(on: Stood, toward: Vec3, width: number, height: number): Promise<SkyPhoto> {
  const planet = PLANETS[on];
  const { clouds } = planet.recipe;
  if (!clouds) throw new Error(`${on} has no towering clouds`);
  return photographSky(on, normalize(toward), 1, [width, height], async (device, sun) => {
    const shell = hurried(createCloudShellPatiently(device, planet))!;
    await compiled(device);
    const encoder = device.createCommandEncoder();
    shell.renew(encoder, { sun, cloudDrift: [0, 0, 0] });
    device.queue.submit([encoder.finish()]);
    return {
      wgsl: `${cloudscapeFarWgsl(clouds, planet, FAR_CLOUDS)}
fn withClouds(origin: vec3f, direction: vec3f, behind: vec3f) -> vec3f {
  let sun = frame.sun.xyz;
  let clouds = cloudsFar(origin, direction, sun, behind, sunLightAt(origin, sun, frame.sun.w), skyAmbient(normalize(origin), sun));
  return behind * clouds.a + clouds.rgb;
}`,
      over: 'withClouds(origin, direction, behind)',
      entries: [{ binding: FAR_CLOUDS.shell, resource: shell.view }, { binding: FAR_CLOUDS.sampler, resource: shell.sampler }],
    };
  });
}

const LEAP = { metresUp: 3000, beta: 0.4, stretch: 0.12, shown: 0.15 } as const;

export async function photographLeap(on: Stood, width: number, height: number): Promise<{ readonly png: string; readonly brightest: number; readonly errors: readonly string[] }> {
  const planet = PLANETS[on];
  const { device, errors } = await standOn(on);
  const up = RIFT_FRAME.up;
  const camera = scale(up, surfaceRadius(planet, up) + LEAP.metresUp);
  const toward = normalize(planet.recipe.sky?.globe.toward ?? RIFT_FRAME.across);
  const { frame } = bareSight({ camera, forward: toward, up, aspect: width / height, size: [width, height], seed: SEED });
  frame.set([...toward, 1], FRAME.offsets.rush);
  frame.set([...normalize(tangentPart(up, toward)), LEAP.beta], FRAME.offsets.rushOver);
  frame.set([LEAP.stretch, LEAP.shown, 0, 0], FRAME.offsets.rushDrawn);
  const buffer = device.createBuffer({ size: frame.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, frame);
  const leap = createHyperdrivePass(device, buffer, createAtmosphereLuts(device), createCloudNoise(device, SEED), planet);
  await compiled(device);
  const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
  const [color, space, output] = [0, 1, 2].map(() => device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage })) as [GPUTexture, GPUTexture, GPUTexture];
  const depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage });
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const halves = new Uint16Array(await readBack(device, bytesPerRow * height, (encoder, into) => {
    leap.draw(encoder, { color, depth }, space, output);
    encoder.copyTextureToBuffer({ texture: output }, { buffer: into, bytesPerRow }, [width, height]);
  }));
  leap.rest();
  return { png: pictureOf(halves, bytesPerRow, width, height), brightest: brightestOf(halves), errors };
}

declare global {
  interface Window {
    planetStage?: { readonly sights: readonly string[]; readonly measureTiles: typeof measureTiles; readonly photograph: typeof photograph; readonly photographHeavens: typeof photographHeavens; readonly photographFarClouds: typeof photographFarClouds; readonly photographLeap: typeof photographLeap };
  }
}

window.planetStage = { sights: Object.keys(SIGHTS), measureTiles, photograph, photographHeavens, photographFarClouds, photographLeap };
