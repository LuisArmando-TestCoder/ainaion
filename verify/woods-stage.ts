/** @central The woods on the round planet, on a real graphics card, with the ground under them and their own shade, and without the rest of the world. */
import { createAtmosphereLuts } from '../src/engine/gpu/atmosphere-luts.ts';
import { CASTER_FLOATS } from '../src/engine/gpu/casters.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createPassingShadeMaps } from '../src/engine/gpu/passing-shade.ts';
import { createSandPass } from '../src/engine/gpu/sand-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { createTerrainPass } from '../src/engine/gpu/terrain-pass.ts';
import { createTreeShadePass } from '../src/engine/gpu/tree-shade-pass.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { createWindTexture } from '../src/engine/gpu/wind-texture.ts';
import { createWoodPass, createWoodShade, createWoodShelf } from '../src/engine/gpu/wood-pass.ts';
import { createWorldResources } from '../src/engine/gpu/world-resources.ts';
import { add, anyPerpendicular, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { GIANT_PRINT_FLOATS } from '../src/engine/world/giant-print.ts';
import { createGroundMap } from '../src/engine/world/ground-map.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { createWoods, STORYBOOK_BIOMES, WOODS } from '../src/engine/world/woodland/index.ts';
import { countryAt, HABITAT } from '../src/engine/world/woodland/habitats.ts';
import { bareSight } from './planet-sight.ts';

const SEED = 7;
const EXPOSURE = 0.2;
const REACH_OF_GROUND = 4;

interface Sight {
  readonly wood: 'storybook forest' | 'golden valley' | 'misty coast';
  readonly metresIn: number;
  readonly metresUp: number;
  readonly turn: number;
  readonly pitch: number;
}

const planet = buildPlanet(SEED, { ...FIRST_PLANET, biomes: STORYBOOK_BIOMES });
const SPOTS = 3000;
const spots = Array.from({ length: SPOTS }, (_, index): Vec3 => {
  const height = 1 - (2 * (index + 0.5)) / SPOTS;
  const flat = Math.sqrt(1 - height * height);
  return [flat * Math.cos(index * 2.399963), height, flat * Math.sin(index * 2.399963)];
});
const woods = createWoods(planet, { isClear: () => true, pathMetres: () => REACH_OF_GROUND });

async function setTheStage() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize } });
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message));
  const shadeMap = createTreeShadeMap(device);
  const world = createWorldResources(device, planet, FRAME.floats * 4, createAtmosphereLuts(device), [createSandPass(device)], createWindTexture(device), shadeMap, createPassingShadeMaps(device), createGroundMap([], []).texels);
  const terrain = createTerrainPass(device, world, planet);
  const shelf = createWoodShelf(device);
  hurried(shelf.fill());
  const pass = createWoodPass(device, world, planet, shelf, woods);
  const shade = createTreeShadePass(device, shadeMap, { fill: function* () {}, isFull: () => true, draw: () => 0 }, createWoodShade(device, shadeMap, shelf, woods));
  device.queue.writeBuffer(world.casters, 0, new Float32Array(CASTER_FLOATS));
  await compiled(device);
  return { device, world, terrain, pass, shade, errors };
}

function placeIn({ wood, metresIn }: Pick<Sight, 'wood' | 'metresIn'>): Vec3 {
  const misses = (up: Vec3): number => Math.abs(HABITAT[wood].inside!(countryAt(up, planet.recipe.shape.radius, SEED)) - metresIn) + (woods.thickness(up) > 0.4 ? 0 : 1000);
  return spots.reduce((best, up) => (misses(up) < misses(best) ? up : best));
}

let stage: ReturnType<typeof setTheStage> | undefined;

const wide = (half: number): number => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);
const shown = (light: number): number => 255 * (1 - Math.exp(-light * EXPOSURE)) ** (1 / 2.2);

export async function photograph({ metresUp, turn, pitch, ...place }: Sight, width: number, height: number): Promise<{ readonly png: string; readonly triangles: number; readonly errors: readonly string[]; readonly sown: number }> {
  const { device, world, terrain, pass: woodPass, shade, errors } = await (stage ??= setTheStage());
  const up = placeIn(place);
  const east = anyPerpendicular(up);
  const north = normalize([up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]]);
  const camera = scale(up, surfaceRadius(planet, up) + metresUp);
  const forward = normalize(add(add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn))), scale(up, Math.tan(pitch))));
  const { frame, viewProjection } = bareSight({ camera, forward, up, aspect: width / height, size: [width, height], seed: SEED });
  const sun = [...frame.subarray(FRAME.offsets.sun!, FRAME.offsets.sun! + 3)] as unknown as Vec3;
  device.queue.writeBuffer(world.frame, 0, frame);
  world.ground.attend(camera);
  const plots = (['standing', 'low'] as const).flatMap((storey) => woods.plotsNear(up, WOODS.reach[storey]).map((plot) => woods.plotAt(plot, storey)));
  woodPass.sort({ camera, viewProjection, detail: 1 });
  const color = device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT });
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const into = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const encoder = device.createCommandEncoder();
  shade.renew(encoder, [], camera, sun);
  const stirring = encoder.beginComputePass();
  woodPass.stir(stirring);
  stirring.end();
  const pass = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), clearValue: [1.6, 2.1, 2.6, 1], loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
  const triangles = woodPass.draw(pass);
  terrain.draw(pass, camera, viewProjection, new Float32Array(GIANT_PRINT_FLOATS));
  pass.end();
  encoder.copyTextureToBuffer({ texture: color }, { buffer: into, bytesPerRow }, [width, height]);
  device.queue.submit([encoder.finish()]);
  await into.mapAsync(GPUMapMode.READ);
  const halves = new Uint16Array(into.getMappedRange().slice(0));
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d')!;
  const picture = pen.createImageData(width, height);
  for (let at = 0; at < width * height; at++) {
    const start = (Math.floor(at / width) * bytesPerRow) / 2 + (at % width) * 4;
    picture.data.set([shown(wide(halves[start]!)), shown(wide(halves[start + 1]!)), shown(wide(halves[start + 2]!)), 255], at * 4);
  }
  pen.putImageData(picture, 0, 0);
  return { png: canvas.toDataURL('image/png'), triangles, errors, sown: plots.reduce((sum, { plants }) => sum + plants.length, 0) };
}

declare global {
  interface Window {
    woodsStage?: { readonly photograph: typeof photograph };
  }
}

window.woodsStage = { photograph };
