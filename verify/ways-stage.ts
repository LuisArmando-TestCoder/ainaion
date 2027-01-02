/** @central The rivers, falls, paths and bridges of Voluna on a graphics card, with the ground under them and without the rest of the world. Every sight is found in the river net and in the paths themselves, so it follows them when they change: the tallest fall, a reach of the longest river, its mouth, and the longest bridge of every level. */
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { createAirLayer, FLAT_PIECE } from '../src/engine/gpu/air-layer.ts';
import { createAtmosphereLuts } from '../src/engine/gpu/atmosphere-luts.ts';
import { createBridgeShelf, createMasonryShelfPatiently } from '../src/engine/gpu/bridge-works.ts';
import { CASTER_FLOATS } from '../src/engine/gpu/casters.ts';
import { bakeGrit, bakeLumps } from '../src/engine/gpu/grit-bake.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createMasonryPass } from '../src/engine/gpu/masonry-pass.ts';
import { createMountainWorksPass, drawnTogether } from '../src/engine/gpu/mountain-works-pass.ts';
import { createPassingShadeMaps } from '../src/engine/gpu/passing-shade.ts';
import { createGroundUnderWater } from '../src/engine/gpu/ground-under-water.ts';
import { createRiverPass } from '../src/engine/gpu/river-pass.ts';
import { createRippleField, RIPPLE_FLOATS } from '../src/engine/physics/ripples.ts';
import { wavesOfFalls } from '../src/engine/physics/fall-waves.ts';
import { createSandPass } from '../src/engine/gpu/sand-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { createGroundLayers } from '../src/engine/gpu/ground-layers.ts';
import { createTerrainPass } from '../src/engine/gpu/terrain-pass.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { createWoodPass, createWoodShelf } from '../src/engine/gpu/wood-pass.ts';
import { createWindTexture } from '../src/engine/gpu/wind-texture.ts';
import { fallMistWgsl } from '../src/engine/gpu/shaders/fall-mist.wgsl.ts';
import { createWorldResources } from '../src/engine/gpu/world-resources.ts';
import { add, cross, distanceBetween, hurried, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import type { BridgeName } from '../src/engine/world/bridges/index.ts';
import { GIANT_PRINT_FLOATS } from '../src/engine/world/giant-print.ts';
import { createGroundMap } from '../src/engine/world/ground-map.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { banksOf, directionIn } from '../src/engine/world/rivers/index.ts';
import { createWoods, type PlanetWoods } from '../src/engine/world/woodland/index.ts';
import { VOLUNA_OF_THE_WORLD } from '../tests/support/voluna-of-the-world.ts';
import { bareSight } from './planet-sight.ts';
import { pictureOf, readBack } from './read-back.ts';

const SEED = WORLD_SEED;
const SECONDS = 3.7;
const planet = buildPlanet(SEED, VOLUNA_OF_THE_WORLD);
const rivers = planet.recipe.rivers!;
const trails = planet.recipe.trails!;
const PLANTED = { metres: 45, drift: 4 } as const;
const woods = createWoods(planet, { isClear: (up, metres) => trails.isClearOfBridges(up, metres, SEED), pathMetres: () => PLANTED.metres });

type Along = readonly [ahead: number, aside: number, high: number];

interface Sight {
  readonly eye: Vec3;
  readonly target: Vec3;
  readonly isSunBehind?: boolean;
  readonly isPlanted?: boolean;
}

const level = (way: Vec3, at: Vec3): Vec3 => normalize(cross(cross(normalize(at), way), normalize(at)));

function sightFrom(at: Vec3, toward: Vec3, from: Along, to: Along): Sight {
  const way = level(toward, at);
  const aside = cross(way, normalize(at));
  const placed = ([front, side, high]: Along): Vec3 => {
    const up = normalize(add(at, add(scale(way, front), scale(aside, side))));
    return scale(up, surfaceRadius(planet, up) + high);
  };
  return { eye: placed(from), target: placed(to) };
}

const longestRiver = () => rivers.netOf(SEED).lines.reduce((longest, next) => (next.length > longest.length ? next : longest));

function onChannel(from: Along, to: Along): Sight {
  const line = longestRiver();
  const runs = line.map((_, index) => Math.min(...line.slice(index, index + 24).map(({ carved }) => carved)));
  const calm = line.map(({ level }, index) => level - (line[index + 24]?.level ?? -Infinity) < 3);
  const best = runs.reduce((deepest, run, index) => (calm[index] && run > runs[deepest]! ? index : deepest), 0);
  return onRiver((best + 8) / (line.length - 3), from, to);
}

function onRiver(share: number, from: Along, to: Along): Sight {
  const line = longestRiver();
  const index = Math.floor(share * (line.length - 3));
  const [at, next] = [line[index]!, line[index + 2]!].map((point) => scale(directionIn(rivers.country, point.at), planet.recipe.shape.radius)) as [Vec3, Vec3];
  return sightFrom(at, sub(next, at), from, to);
}

function onFall(from: (drop: number) => Along, to: (drop: number) => Along, most: 'drop' | 'half' = 'drop'): Sight {
  const { lip, toward, drop } = rivers.fallsOf(SEED).reduce((greatest, next) => (next[most] > greatest[most] ? next : greatest));
  return sightFrom(lip, toward, from(drop), to(drop));
}

function onBridge(name: BridgeName, from: (long: number) => Along, to: Along): Sight {
  const { foot, ahead, long } = trails.bridgesOf(SEED).filter(({ level: { name: called } }) => called === name).reduce((longest, next) => (next.long > longest.long ? next : longest));
  const { eye } = sightFrom(foot, ahead, from(long), to);
  return { eye, target: add(foot, add(scale(ahead, to[0]), scale(normalize(foot), to[2]))) };
}

function onReeds(from: Along, to: Along): Sight {
  const { radius } = planet.recipe.shape;
  const line = longestRiver();
  const reeds = banksOf(rivers, SEED).filter(({ kind }) => kind === 'reed');
  const middles = line.map(({ at }) => directionIn(rivers.country, at));
  const drift = middles.map((up) => reeds.filter((reed) => distanceBetween(reed.up, up) * radius < PLANTED.drift).length);
  const thickest = drift.reduce((best, count, index) => (count > drift[best]! ? index : best), 0);
  return { ...onRiver(thickest / (line.length - 3), from, to), isPlanted: true };
}

const PEAKS = { across: 60, within: 1300, lower: 45 } as const;

function onGreat([x, y, z]: Vec3, [tx, ty, tz]: Vec3): Sight {
  const { foot, ahead, up, aside } = trails.bridgesOf(SEED).at(-1)!;
  const placed = (front: number, high: number, side: number): Vec3 => add(foot, add(scale(ahead, front), add(scale(up, high), scale(aside, side))));
  return { eye: placed(x, y, z), target: placed(tx, ty, tz) };
}

function onApproach(end: number): Sight {
  const { long } = trails.bridgesOf(SEED).at(-1)!;
  return onGreat([end * (long / 2 + 34), 15, 9], [end * (long / 2 + 12), 0, 0]);
}

function onRoadEnd(): Sight {
  const [before, last] = trails.roadsOf(SEED)[0]!.slice(-20).filter((_, index) => index % 19 === 0) as [Vec3, Vec3];
  return sightFrom(last, sub(last, before), [-24, 6, 14], [2, 0, 0]);
}

const besideBridge = (long: number): Along => [-0.62 * long, 0.4 * long, 2 + 0.08 * long];

const SIGHTS: Readonly<Record<string, () => Sight>> = {
  fall: () => onFall((drop) => [1.5 * drop + 9, 9, 2.2], (drop) => [0, 0, -0.45 * drop]),
  wall: () => onFall((drop) => [0.55 * drop + 5, 11, 2], (drop) => [0, -1, -0.35 * drop]),
  plunge: () => onFall((drop) => [0.5 * drop + 11, 5, 2], (drop) => [0, 0, 1 - drop]),
  bow: () => ({ ...onFall((drop) => [0.9 * drop + 10, -5, 5], (drop) => [0, 0, 4 - drop]), isSunBehind: true }),
  lip: () => onFall(() => [-15, 5, 2.6], () => [10, 0, 0]),
  over: () => onFall(() => [-9, -5, 3.2], () => [9, 2, 0], 'half'),
  under: () => onFall((drop) => [0.4 * drop + 8, 5, 2], () => [0, 0, 0], 'half'),
  pool: () => onFall((drop) => [0.35 * drop + 17, 7, 5], (drop) => [0.3 * drop + 4, 0, 0], 'half'),
  bank: () => onRiver(0.3, [-5, -6, 2.2], [9, -1, 0]),
  source: () => onRiver(0, [-9, 5, 2.2], [12, 0, 0]),
  shore: () => onRiver(0.3, [-7, 6, 1.7], [6, 0, 0]),
  reeds: () => onReeds([-7, 4, 1.7], [3, 0, 0.2]),
  river: () => onRiver(0.7, [-10, 7, 1.8], [12, -1, 0]),
  mouth: () => onRiver(0.98, [-16, 10, 6], [22, 0, 0]),
  above: () => onRiver(0.5, [-150, 40, 130], [40, 0, 0]),
  mountains: () => onRiver(0.6, [0, 60, 14], [-220, 0, 12]),
  cascade: () => onRiver(0.06, [55, 14, 6], [0, 0, 6]),
  channel: () => onChannel([-14, 0, 9], [40, 0, 0]),
  peak: () => towardPeak(3, 480),
  ranges: () => towardPeak(150, 900),
  planks: () => onBridge('planks', besideBridge, [0, 0, 0.6]),
  railed: () => onBridge('railed', besideBridge, [0, 0, 0.6]),
  arched: () => onBridge('arched', besideBridge, [0, 0, 0.6]),
  stone: () => onBridge('stone', besideBridge, [0, 0, 0.6]),
  fortress: () => onBridge('fortress', (long) => [-0.68 * long, 0.18 * long, 26], [0, 0, 12]),
  span: () => onGreat([-30, -30, 95], [35, -18, 0]),
  walk: () => onGreat([-75, 5.4, 1.2], [-20, 7.4, -1]),
  merlons: () => onGreat([-45, 5.9, 3.2], [-39, 4.3, 5.6]),
  pier: () => onGreat([-62, -22, 34], [-39, -14, 0]),
  tower: () => onGreat([-24, 8, 27], [0, 24, 10.7]),
  stairway: () => onGreat([-3.4, 14.4, 9.2], [3.6, 15.6, 12.8]),
  well: () => onGreat([1.2, 6, 11.9], [-1.4, 22, 9.6]),
  curtain: () => onGreat([-215, 9, -32], [-178, 4, -14]),
  setsOut: () => onApproach(-1),
  goesOn: () => onApproach(1),
  meetsPath: () => onRoadEnd(),
  gate: () => onBridge('fortress', (long) => [-0.5 * long - 42, 5, 2], [-150, 0, 11]),
};

function towardPeak(high: number, short: number): Sight {
  const { country } = rivers;
  const heightOver = (at: readonly [number, number]): number => surfaceRadius(planet, directionIn(country, at));
  const places = Array.from({ length: PEAKS.across ** 2 }, (_, index) => [((index % PEAKS.across) / (PEAKS.across - 1) - 0.5) * 2 * PEAKS.within, (Math.floor(index / PEAKS.across) / (PEAKS.across - 1) - 0.5) * 2 * PEAKS.within] as const);
  const [x, z] = places.reduce((highest, at) => (heightOver(at) > heightOver(highest) ? at : highest));
  const long = Math.hypot(x, z);
  const eye = directionIn(country, [x * (1 - short / long), z * (1 - short / long)]);
  const peak = directionIn(country, [x, z]);
  return { eye: scale(eye, surfaceRadius(planet, eye) + high), target: scale(peak, surfaceRadius(planet, peak) - PEAKS.lower) };
}

async function setTheStage() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize } });
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message));
  const world = createWorldResources(device, planet, FRAME.floats * 4, createAtmosphereLuts(device), [createSandPass(device)], createWindTexture(device), createTreeShadeMap(device), createPassingShadeMaps(device), createGroundMap([], []).texels);
  const noise = createCloudNoise(device, SEED);
  const terrain = createTerrainPass(device, world, createGroundLayers(device, noise), planet);
  const works = drawnTogether([createMountainWorksPass(device, world, planet, createBridgeShelf(device, trails.bridgesOf(SEED), trails.roadsOf(SEED), SEED), noise), createMasonryPass(device, world, planet, hurried(createMasonryShelfPatiently(device, trails.bridgesOf(SEED), SEED)), noise)]);
  const water = createRiverPass(device, world, planet);
  const shelf = createWoodShelf(device);
  hurried(shelf.fill());
  const plants = createWoodPass(device, world, planet, shelf, shown, { grit: bakeGrit(device), lumps: bakeLumps(device) });
  const mist = createAirLayer(device, world, 'fall mist', fallMistWgsl(planet), { vertices: FLAT_PIECE, pieces: rivers.fallsOf(SEED).length });
  device.queue.writeBuffer(world.casters, 0, new Float32Array(CASTER_FLOATS));
  await compiled(device);
  return { device, world, terrain, works, water, ground: createGroundUnderWater(device), plants, mist, errors };
}

let showsPlants = false;
const shown: PlanetWoods = { ...woods, isAround: (eye) => showsPlants && woods.isAround(eye) };

let stage: ReturnType<typeof setTheStage> | undefined;

export async function photograph(name: string, width: number, height: number): Promise<{ readonly png: string; readonly built: number; readonly wet: number; readonly errors: readonly string[] }> {
  const { device, world, terrain, works, water, ground, plants, mist, errors } = await (stage ??= setTheStage());
  const { eye: camera, target, isSunBehind = false, isPlanted = false } = SIGHTS[name]!();
  const { frame, viewProjection } = bareSight({ camera, forward: normalize(sub(target, camera)), up: normalize(camera), aspect: width / height, size: [width, height], seed: SEED, isSunBehind });
  frame[FRAME.offsets.camera! + 3] = SECONDS;
  const ripples = new Float32Array(RIPPLE_FLOATS);
  const field = createRippleField();
  field.pour(wavesOfFalls(rivers.fallsOf(SEED), camera));
  frame[FRAME.offsets.screen! + 3] = field.pack(SECONDS, ripples);
  device.queue.writeBuffer(world.ripples, 0, ripples);
  device.queue.writeBuffer(world.frame, 0, frame);
  world.ground.attend(camera);
  showsPlants = isPlanted;
  if (isPlanted) (['standing', 'low'] as const).forEach((storey) => woods.plotsNear(normalize(target), PLANTED.metres).forEach((plot) => woods.plotAt(plot, storey)));
  plants.sort({ camera, viewProjection, detail: 1 });
  const color = device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  let [built, wet] = [0, 0];
  const halves = new Uint16Array(await readBack(device, bytesPerRow * height, (encoder, into) => {
    const stirring = encoder.beginComputePass();
    plants.stir(stirring);
    stirring.end();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), clearValue: [1.6, 2.1, 2.6, 1], loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    terrain.draw(pass, camera, sidePlanes(viewProjection), new Float32Array(GIANT_PRINT_FLOATS));
    plants.draw(pass);
    built = works.draw(pass, { camera, viewProjection });
    pass.end();
    let over: GPURenderPassEncoder | undefined;
    wet = water.draw(() => (over ??= ground.passOver(encoder, { color, depth })), { camera, viewProjection });
    over?.end();
    const air = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), loadOp: 'load', storeOp: 'store' }] });
    mist.draw(air, { color, depth });
    air.end();
    encoder.copyTextureToBuffer({ texture: color }, { buffer: into, bytesPerRow }, [width, height]);
  }));
  return { png: pictureOf(halves, bytesPerRow, width, height), built, wet, errors };
}

declare global {
  interface Window {
    waysStage?: { readonly sights: readonly string[]; readonly photograph: typeof photograph };
  }
}

window.waysStage = { sights: Object.keys(SIGHTS), photograph };
