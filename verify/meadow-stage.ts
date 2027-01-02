/** @central The meadow of a planet up close and far away, on a real graphics card: its ground, its grass and its little flowers, without the rest of the world. A sight may hang a canopy with one gap over the grass, so that a single ray of light falls into shade. */
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { createAtmosphereLuts } from '../src/engine/gpu/atmosphere-luts.ts';
import { CASTER_FLOATS } from '../src/engine/gpu/casters.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { growAhead } from '../src/engine/gpu/scattered-pass.ts';
import { createGrassPass } from '../src/engine/gpu/grass-pass.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createPassingShadeMaps } from '../src/engine/gpu/passing-shade.ts';
import { createSandPass } from '../src/engine/gpu/sand-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { createGroundLayers } from '../src/engine/gpu/ground-layers.ts';
import { createTerrainPass } from '../src/engine/gpu/terrain-pass.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { createWildflowerPass, FLOWER_FIELDS } from '../src/engine/gpu/wildflower-pass.ts';
import { createWindTexture } from '../src/engine/gpu/wind-texture.ts';
import { createWorldResources } from '../src/engine/gpu/world-resources.ts';
import { add, anyPerpendicular, cross, normalize, rotateAround, scale, type Vec3 } from '../src/engine/math/index.ts';
import { GIANT_PRINT_FLOATS } from '../src/engine/world/giant-print.ts';
import { GRASS, GRASS_LAYERS } from '../src/engine/world/grass-field.ts';
import { createGroundMap } from '../src/engine/world/ground-map.ts';
import { buildPlanet, surfaceRadius, type Planet } from '../src/engine/world/planet.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { gatheredAt } from '../src/engine/world/wild-turf.ts';
import { sunAxes } from '../src/engine/world/sun-lens.ts';
import { anchorAt, WIND_CELL_FLOATS, WIND_FLOATS } from '../src/engine/world/wind-params.ts';
import { VOLUNA_OF_THE_WORLD } from '../tests/support/voluna-of-the-world.ts';
import { bareSight } from './planet-sight.ts';

const SEED = 7;
const EXPOSURE = 0.16;
const SKY = [3.5, 4.5, 5.5, 1];
const NIGHT = [0.12, 0.13, 0.22, 1];
const JUDGED_METRES = 22;
const FAR_METRES = [22, 38] as const;
const SEEN_SHARE = 0.03;
const NEAR_PLANE = 0.05;
const NIGHT_EYES = 9;
const PATCH_PIXELS = 60;

export interface MeadowSight {
  readonly metresUp: number;
  readonly turn: number;
  readonly pitch: number;
  readonly walkerAhead: number;
  readonly aside?: number;
  readonly wind: number;
  readonly fovY?: number;
  readonly isUnderCanopy?: boolean;
  readonly fromComb?: number;
  readonly isNight?: boolean;
  readonly detail?: number;
  readonly land?: keyof typeof LANDS;
  readonly countsPixels?: boolean;
  readonly seconds?: number;
}

export interface MeadowPicture {
  readonly png: string;
  readonly corners: Readonly<Record<string, readonly number[]>>;
  readonly painted: Readonly<Record<string, number>>;
  readonly bald: number;
  readonly baldest: number;
  readonly farBald: number;
  readonly farBaldest: number;
  readonly farStain: number;
  readonly errors: readonly string[];
}

const voluna = buildPlanet(SEED, VOLUNA_OF_THE_WORLD);
const firstPlanet = buildPlanet(SEED, FIRST_PLANET);
const SEARCHED = 6000;
const AROUND_METRES = 25;
const DRY_METRES = 1;
const THICK = 0.1;

function spotOn(planet: Planet, isFit: (up: Vec3) => boolean): Vec3 {
  const steps = [0, 1, 2, 3, 4, 5].map((step) => (step * Math.PI) / 3);
  const isDry = (up: Vec3): boolean => surfaceRadius(planet, up) > planet.recipe.shape.radius + planet.recipe.terrain.seaLevel + DRY_METRES;
  const around = (up: Vec3): readonly Vec3[] => steps.map((turn) => normalize(add(up, scale(rotateAround(anyPerpendicular(up), up, turn), AROUND_METRES / planet.recipe.shape.radius))));
  for (let index = 0; index < SEARCHED; index++) {
    const y = 1 - (2 * index + 1) / SEARCHED;
    const turn = index * Math.PI * (3 - Math.sqrt(5));
    const up: Vec3 = [Math.sqrt(1 - y * y) * Math.cos(turn), y, Math.sqrt(1 - y * y) * Math.sin(turn)];
    if ([up, ...around(up)].every((spot) => isDry(spot) && isFit(spot))) return up;
  }
  throw new Error('No such land.');
}

const biomeOn = (planet: Planet, up: Vec3): ReturnType<Planet['biomeAt']> => planet.biomeAt(scale(up, surfaceRadius(planet, up)), up);

const LANDS = {
  prairie: () => ({ planet: voluna, up: voluna.recipe.places(SEED).prairie!.up }),
  'first meadow': () => ({ planet: firstPlanet, up: spotOn(firstPlanet, (up) => biomeOn(firstPlanet, up).meadow > 0.95) }),
  'first dunes': () => ({ planet: firstPlanet, up: spotOn(firstPlanet, (up) => biomeOn(firstPlanet, up).sand > 0.9 && gatheredAt(up, SEED, firstPlanet.recipe.shape.radius) > THICK) }),
  'first snow': () => ({ planet: firstPlanet, up: spotOn(firstPlanet, (up) => biomeOn(firstPlanet, up).snow > 0.8 && gatheredAt(up, SEED, firstPlanet.recipe.shape.radius) > 0) }),
  'first tundra': () => ({ planet: firstPlanet, up: spotOn(firstPlanet, (up) => biomeOn(firstPlanet, up).rock > 0.8 && gatheredAt(up, SEED, firstPlanet.recipe.shape.radius) > 0) }),
} as const;

function letDrawsBeRead(device: GPUDevice): void {
  const create = device.createBuffer.bind(device);
  device.createBuffer = (asked) => create({ ...asked, usage: asked.usage & GPUBufferUsage.INDIRECT ? asked.usage | GPUBufferUsage.COPY_SRC : asked.usage });
}

function letEveryPixelCount(device: GPUDevice): void {
  const [compile, assemble, assembleLater] = [device.createShaderModule.bind(device), device.createRenderPipeline.bind(device), device.createRenderPipelineAsync.bind(device)];
  const throughAll = (asked: GPURenderPipelineDescriptor): GPURenderPipelineDescriptor => (asked.depthStencil ? { ...asked, depthStencil: { ...asked.depthStencil, depthCompare: 'always' } } : asked);
  device.createShaderModule = (asked) => compile({ ...asked, code: asked.code.replaceAll('discard;', '') });
  device.createRenderPipeline = (asked) => assemble(throughAll(asked));
  device.createRenderPipelineAsync = (asked) => assembleLater(throughAll(asked));
}

async function setTheStage(planet: Planet, countsPixels: boolean) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize, maxBufferSize: adapter.limits.maxBufferSize } });
  letDrawsBeRead(device);
  if (countsPixels) letEveryPixelCount(device);
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message));
  const shadeMap = createTreeShadeMap(device);
  const wind = createWindTexture(device);
  const world = createWorldResources(device, planet, FRAME.floats * 4, createAtmosphereLuts(device), [createSandPass(device)], wind, shadeMap, createPassingShadeMaps(device), createGroundMap([], []).texels.map(() => 255));
  const terrain = createTerrainPass(device, world, createGroundLayers(device, createCloudNoise(device, SEED)), planet);
  const plants = [
    ...GRASS_LAYERS.map((layer) => ({ name: layer.name, pass: createGrassPass(device, world, planet, layer) })),
    ...FLOWER_FIELDS.map((field) => ({ name: field.layer.name, pass: createWildflowerPass(device, world, planet, field) })),
  ];
  device.queue.writeBuffer(world.casters, 0, new Float32Array(CASTER_FLOATS));
  await compiled(device);
  return { device, world, wind, shadeMap, terrain, plants, errors };
}

const CANOPY_WGSL = `
@fragment
fn canopy(@builtin(position) at: vec4f) -> @builtin(frag_depth) f32 {
  let place = (at.xy / ${TREE_SHADE.pixels}.0 - 0.5) * 2.0 * REACH;
  let gap = (fract(place / 8.0 + 0.5) - 0.5) * 8.0;
  let turn = atan2(gap.y, gap.x);
  if (length(gap) < 1.7 + 0.35 * sin(turn * 5.0) + 0.2 * sin(turn * 11.0)) {
    discard;
  }
  return 0.95;
}
override REACH: f32 = 1.0;
@vertex
fn whole(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index & 1u) * 4.0 - 1.0, f32(index >> 1u) * 4.0 - 1.0, 0.5, 1.0);
}
`;

function hangCanopy({ device, shadeMap }: Awaited<ReturnType<typeof setTheStage>>, encoder: GPUCommandEncoder, around: Vec3, sun: Vec3, isHung: boolean): void {
  const lens = new Float32Array(TREE_SHADE_LENS.floats);
  const axes = sunAxes(sun);
  if (isHung) lens.set([...around, 1, ...axes.right, 0, ...axes.over, 0, ...sun, 0]);
  device.queue.writeBuffer(shadeMap.lens, 0, Float32Array.of(...lens, ...lens));
  if (!isHung) return;
  const module = device.createShaderModule({ code: CANOPY_WGSL });
  TREE_SHADE.reaches.forEach((REACH, baseArrayLayer) => {
    const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'whole' }, fragment: { module, entryPoint: 'canopy', constants: { REACH }, targets: [] }, depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'always' } });
    const pass = encoder.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: shadeMap.texture.createView({ dimension: '2d', baseArrayLayer, arrayLayerCount: 1 }), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    pass.setPipeline(pipeline);
    pass.draw(3);
    pass.end();
  });
}

function steadyWind(metresPerSecond: number): Float32Array<ArrayBuffer> {
  return new Float32Array(WIND_FLOATS).map((_, index) => (index % WIND_CELL_FLOATS === 0 ? metresPerSecond : 0));
}

let secondsShown = 0;
const stages = new Map<string, ReturnType<typeof setTheStage>>();

function stageOn(planet: Planet, countsPixels: boolean): ReturnType<typeof setTheStage> {
  const key = `${planet.recipe.name} ${countsPixels}`;
  const stage = stages.get(key) ?? setTheStage(planet, countsPixels);
  stages.set(key, stage);
  return stage;
}

const wide = (half: number): number => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);
const shown = (light: number, exposure: number): number => 255 * (1 - Math.exp(-light * exposure)) ** (1 / 2.2);

interface IndirectDraw {
  readonly buffer: GPUBuffer;
  readonly offset: number;
}

function countedDraws(pass: GPURenderPassEncoder): readonly IndirectDraw[] {
  const draws: IndirectDraw[] = [];
  (['drawIndirect', 'drawIndexedIndirect'] as const).forEach((method) => {
    const plainly = GPURenderPassEncoder.prototype[method].bind(pass);
    const noted = (buffer: GPUBuffer, offset: number): undefined => {
      draws.push({ buffer, offset });
      plainly(buffer, offset);
    };
    pass[method] = noted;
  });
  return draws;
}

async function readBack(device: GPUDevice, bytes: number, copy: (encoder: GPUCommandEncoder, into: GPUBuffer) => void): Promise<ArrayBuffer> {
  const into = device.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const encoder = device.createCommandEncoder();
  copy(encoder, into);
  device.queue.submit([encoder.finish()]);
  await into.mapAsync(GPUMapMode.READ);
  return into.getMappedRange().slice(0);
}

function baldness(shownLight: Uint16Array, ground: Uint16Array, [width, height]: readonly [number, number], perRow: number, isNear: (x: number, y: number) => boolean): Pick<MeadowPicture, 'bald' | 'baldest'> {
  const isAlike = (one: ArrayLike<number>, at: number, other: ArrayLike<number>, from: number): boolean => [0, 1, 2].every((channel) => one[at + channel] === other[from + channel]);
  const patches = new Map<number, { land: number; bald: number }>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * perRow + x * 4;
      if (!isNear(x, y)) continue;
      const key = Math.floor(y / PATCH_PIXELS) * width + Math.floor(x / PATCH_PIXELS);
      const patch = patches.get(key) ?? { land: 0, bald: 0 };
      patch.land++;
      if (isAlike(shownLight, at, ground, at)) patch.bald++;
      patches.set(key, patch);
    }
  }
  const all = [...patches.values()];
  const total = all.reduce((sum, { land, bald }) => ({ land: sum.land + land, bald: sum.bald + bald }), { land: 0, bald: 0 });
  return { bald: total.bald / Math.max(total.land, 1), baldest: Math.max(0, ...all.filter(({ land }) => land > PATCH_PIXELS ** 2 / 2).map(({ land, bald }) => bald / land)) };
}

function stains(seen: Uint8ClampedArray, shownLight: Uint16Array, ground: Uint16Array, [width, height]: readonly [number, number], perRow: number, isFar: (x: number, y: number) => boolean): Pick<MeadowPicture, 'farBald' | 'farBaldest' | 'farStain'> {
  const patches = new Map<number, { readonly bald: number[]; readonly grown: number[] }>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isFar(x, y)) continue;
      const at = y * perRow + x * 4;
      const key = Math.floor(y / PATCH_PIXELS) * width + Math.floor(x / PATCH_PIXELS);
      const patch = patches.get(key) ?? { bald: [0, 0, 0, 0], grown: [0, 0, 0, 0] };
      const sums = [0, 1, 2].every((channel) => shownLight[at + channel] === ground[at + channel]) ? patch.bald : patch.grown;
      [0, 1, 2, 3].forEach((channel) => (sums[channel]! += channel === 3 ? 1 : seen[(y * width + x) * 4 + channel]!));
      patches.set(key, patch);
    }
  }
  const all = [...patches.values()];
  const counted = all.reduce((sum, { bald, grown }) => ({ bald: sum.bald + bald[3]!, land: sum.land + bald[3]! + grown[3]! }), { bald: 0, land: 0 });
  const judged = all.filter(({ bald, grown }) => Math.min(bald[3]!, grown[3]!) > (bald[3]! + grown[3]!) * SEEN_SHARE);
  const stainOf = ({ bald, grown }: { readonly bald: readonly number[]; readonly grown: readonly number[] }): number => {
    const means = [bald, grown].map((sums) => sums.slice(0, 3).map((sum) => sum / sums[3]!));
    return Math.hypot(...[0, 1, 2].map((channel) => means[0]![channel]! - means[1]![channel]!)) / Math.hypot(...means[1]!);
  };
  const weight = judged.reduce((sum, { bald }) => sum + bald[3]!, 0);
  const farBaldest = Math.max(0, ...all.filter(({ bald, grown }) => bald[3]! + grown[3]! > PATCH_PIXELS ** 2 / 2).map(({ bald, grown }) => bald[3]! / (bald[3]! + grown[3]!)));
  return { farBaldest, farBald: counted.bald / Math.max(counted.land, 1), farStain: judged.reduce((sum, patch) => sum + stainOf(patch) * patch.bald[3]!, 0) / Math.max(weight, 1) };
}

export async function photograph({ metresUp, turn, pitch, walkerAhead, aside = 0, wind: speed, fovY = 1.05, isUnderCanopy = false, fromComb, isNight = false, detail = 1, land = 'prairie', countsPixels = false, seconds = 0 }: MeadowSight, width: number, height: number): Promise<MeadowPicture> {
  const { planet, up } = LANDS[land]();
  const set = await stageOn(planet, countsPixels);
  const { device, world, wind, terrain, plants, errors } = set;
  const start = normalize(add(up, scale(anyPerpendicular(up), aside / planet.recipe.shape.radius)));
  const camera = scale(start, surfaceRadius(planet, start) + metresUp);
  const flatWay = rotateAround(fromComb === undefined ? voluna.recipe.places(SEED).prairie!.toward : anchorAt(start).east, start, fromComb ?? turn);
  const forward = normalize(add(flatWay, scale(start, Math.tan(pitch))));
  const walkerUp = normalize(add(camera, scale(flatWay, walkerAhead)));
  const walker = scale(walkerUp, surfaceRadius(planet, walkerUp));
  const { frame, viewProjection } = bareSight({ camera, forward, up: start, aspect: width / height, size: [width, height], seed: SEED, fovY });
  const put = (name: string, values: ArrayLike<number>): void => frame.set(values, FRAME.offsets[name]);
  const right = normalize(cross(forward, start));
  const daylight = normalize(add(add(scale(flatWay, 0.72), scale(start, 0.62)), scale(right, 0.45)));
  const sun = isNight ? normalize(add(scale(start, -0.7), scale(right, 0.4))) : daylight;
  const anchor = anchorAt(walkerUp);
  put('camera', [...camera, seconds]);
  put('sun', [...sun, 20]);
  put('centre', [...walker, 0]);
  put('walker', [...scale(start, 1), 0]);
  put('moon', [...scale(daylight, planet.recipe.shape.radius * 60), 1]);
  put('tree', [0, 0, 0, detail]);
  put('windCentre', [...anchor.centre, speed]);
  put('windEast', [...anchor.east, 0]);
  wind.write(steadyWind(speed));
  device.queue.writeBuffer(world.frame, 0, frame);
  world.ground.attend(camera);
  const color = device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const target = (loadOp: GPULoadOp): GPURenderPassDescriptor => ({
    colorAttachments: [{ view: color.createView(), clearValue: isNight ? NIGHT : SKY, loadOp, storeOp: 'store' }],
    depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: loadOp, depthStoreOp: 'store' },
  });
  const encoder = device.createCommandEncoder();
  hangCanopy(set, encoder, walker, sun, isUnderCanopy);
  secondsShown += GRASS.refreshSeconds * 2;
  const choosing = encoder.beginComputePass();
  growAhead(choosing, plants.map(({ pass }) => pass), { camera, centre: walker, seconds: secondsShown });
  choosing.end();
  const baring = encoder.beginRenderPass(target('clear'));
  terrain.draw(baring, camera, sidePlanes(viewProjection), new Float32Array(GIANT_PRINT_FLOATS));
  baring.end();
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const bareLand = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  encoder.copyTextureToBuffer({ texture: color }, { buffer: bareLand, bytesPerRow }, [width, height]);
  const depthRow = Math.ceil((width * 4) / 256) * 256;
  const landDepth = device.createBuffer({ size: depthRow * height, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  encoder.copyTextureToBuffer({ texture: depth, aspect: 'depth-only' }, { buffer: landDepth, bytesPerRow: depthRow }, [width, height]);
  const queries = device.createQuerySet({ type: 'occlusion', count: plants.length });
  const clearing = encoder.beginRenderPass({ ...target('load'), occlusionQuerySet: queries });
  const counted = plants.map(({ name, pass }, index) => {
    const draws = countedDraws(clearing);
    clearing.beginOcclusionQuery(index);
    pass.draw(clearing, camera, walker);
    clearing.endOcclusionQuery();
    return { name, draws };
  });
  clearing.end();
  const passed = device.createBuffer({ size: plants.length * 8, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  encoder.resolveQuerySet(queries, 0, plants.length, passed, 0);
  device.queue.submit([encoder.finish()]);
  const corners: Record<string, readonly number[]> = {};
  for (const { name, draws } of counted) {
    const costs: number[] = [];
    for (const { buffer, offset } of draws) {
      const args = new Uint32Array(await readBack(device, 8, (copying, into) => copying.copyBufferToBuffer(buffer, offset, into, 0, 8)));
      costs.push(args[0]! * args[1]!);
    }
    corners[name] = costs;
  }
  const samples = new BigUint64Array(await readBack(device, plants.length * 8, (copying, into) => copying.copyBufferToBuffer(passed, 0, into, 0, plants.length * 8)));
  const painted = Object.fromEntries(plants.map(({ name }, index) => [name, Number(samples[index]!)]));
  const halves = new Uint16Array(await readBack(device, bytesPerRow * height, (copying, into) => copying.copyTextureToBuffer({ texture: color }, { buffer: into, bytesPerRow }, [width, height])));
  const ground = new Uint16Array(await readBack(device, bytesPerRow * height, (copying, into) => copying.copyBufferToBuffer(bareLand, 0, into, 0, bytesPerRow * height)));
  const depths = new Float32Array(await readBack(device, depthRow * height, (copying, into) => copying.copyBufferToBuffer(landDepth, 0, into, 0, depthRow * height)));
  const isNear = (x: number, y: number): boolean => depths[(y * depthRow) / 4 + x]! * JUDGED_METRES > NEAR_PLANE;
  const isFar = (x: number, y: number): boolean => FAR_METRES[0] <= NEAR_PLANE / depths[(y * depthRow) / 4 + x]! && NEAR_PLANE / depths[(y * depthRow) / 4 + x]! < FAR_METRES[1];
  const exposure = isNight ? EXPOSURE * NIGHT_EYES : EXPOSURE;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d')!;
  const picture = pen.createImageData(width, height);
  for (let at = 0; at < width * height; at++) {
    const first = (Math.floor(at / width) * bytesPerRow) / 2 + (at % width) * 4;
    picture.data.set([shown(wide(halves[first]!), exposure), shown(wide(halves[first + 1]!), exposure), shown(wide(halves[first + 2]!), exposure), 255], at * 4);
  }
  pen.putImageData(picture, 0, 0);
  return { png: canvas.toDataURL('image/png'), corners, painted, errors, ...baldness(halves, ground, [width, height], bytesPerRow / 2, isNear), ...stains(picture.data, halves, ground, [width, height], bytesPerRow / 2, isFar) };
}

const FAR_OFF = 160;
const JUDGED_IN = 25;

export interface Handover {
  readonly png: string;
  readonly farPng: string;
  readonly offColour: number;
  readonly brightness: number;
  readonly grain: number;
}

async function pixelsOf(png: string, width: number, height: number): Promise<Uint8ClampedArray> {
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
  pen.drawImage(await createImageBitmap(await (await fetch(png)).blob()), 0, 0);
  return pen.getImageData(0, 0, width, height).data;
}

const meanOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

function squaresOf(pixels: Uint8ClampedArray, width: number, height: number): readonly { readonly mean: readonly number[]; readonly grain: number }[] {
  const [across, down] = [Math.floor(width / JUDGED_IN), Math.floor(height / JUDGED_IN)];
  return Array.from({ length: across * down }, (_, square) => {
    const [left, top] = [(square % across) * JUDGED_IN, Math.floor(square / across) * JUDGED_IN];
    const places = Array.from({ length: JUDGED_IN ** 2 }, (__, index) => ((top + Math.floor(index / JUDGED_IN)) * width + left + (index % JUDGED_IN)) * 4);
    const mean = [0, 1, 2].map((channel) => meanOf(places.map((at) => pixels[at + channel]!)));
    return { mean, grain: Math.sqrt(meanOf(places.map((at) => (pixels[at + 1]! - mean[1]!) ** 2))) };
  });
}

export async function handOver(sight: MeadowSight, width: number, height: number): Promise<Handover> {
  const grown = await photograph(sight, width, height);
  const painted = await photograph({ ...sight, walkerAhead: FAR_OFF }, width, height);
  const [standing, laid] = [squaresOf(await pixelsOf(grown.png, width, height), width, height), squaresOf(await pixelsOf(painted.png, width, height), width, height)];
  const offs = standing.map(({ mean }, index) => Math.hypot(...mean.map((value, channel) => value - laid[index]!.mean[channel]!)) / Math.hypot(...mean));
  const over = (each: (square: (typeof standing)[number]) => number): number => meanOf(laid.map(each)) / meanOf(standing.map(each));
  return { png: grown.png, farPng: painted.png, offColour: meanOf(offs), brightness: over(({ mean }) => meanOf(mean)), grain: over(({ grain }) => grain) };
}

declare global {
  interface Window {
    meadowStage?: { readonly photograph: typeof photograph; readonly handOver: typeof handOver };
  }
}

window.meadowStage = { photograph, handOver };
