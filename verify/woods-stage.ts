/** @central The woods on the round planet, on a real graphics card, with the ground under them and their own shade, and without the rest of the world. */
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { createAtmosphereLuts } from '../src/engine/gpu/atmosphere-luts.ts';
import { CASTER_FLOATS } from '../src/engine/gpu/casters.ts';
import { bakeGrit, bakeLumps } from '../src/engine/gpu/grit-bake.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { compiled } from '../src/engine/gpu/late-pipeline.ts';
import { createPassingShadeMaps } from '../src/engine/gpu/passing-shade.ts';
import { createSandPass } from '../src/engine/gpu/sand-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { createGroundLayers } from '../src/engine/gpu/ground-layers.ts';
import { createTerrainPass } from '../src/engine/gpu/terrain-pass.ts';
import { pixelAngle } from '../src/engine/techniques/index.ts';
import { createTreeShadePass } from '../src/engine/gpu/tree-shade-pass.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { createWindTexture } from '../src/engine/gpu/wind-texture.ts';
import { createWoodPass, createWoodShade, createWoodShelf } from '../src/engine/gpu/wood-pass.ts';
import { createWorldResources } from '../src/engine/gpu/world-resources.ts';
import { add, anyPerpendicular, cross, distanceBetween, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { GIANT_PRINT_FLOATS } from '../src/engine/world/giant-print.ts';
import { createGroundMap } from '../src/engine/world/ground-map.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { BUSHES, createWoods, type PlanetWoods, risesAt, STORYBOOK_BIOMES, STORYBOOK_LAYERS, WOODS } from '../src/engine/world/woodland/index.ts';
import { countryAt, HABITAT } from '../src/engine/world/woodland/habitats.ts';
import { bareSight } from './planet-sight.ts';

const NOWHERE = { whole: { middle: [0, 0, 0], reach: 0 }, parts: [] } as const;
const NO_PARTS = { branchByBranch: NOWHERE, atOnce: NOWHERE };

const SEED = 7;
const EXPOSURE = 0.2;
const REACH_OF_GROUND = 4;

interface Sight {
  readonly wood: 'storybook forest' | 'golden valley' | 'misty coast';
  readonly shows?: 'thicket' | 'nursery';
  readonly beingAhead?: number;
  readonly beingBeside?: number;
  readonly kinds?: readonly string[];
  readonly away?: number;
  readonly metresIn: number;
  readonly metresUp: number;
  readonly turn: number;
  readonly pitch: number;
  readonly metresFromOak?: number;
}

const planet = buildPlanet(SEED, { ...FIRST_PLANET, biomes: STORYBOOK_BIOMES, layers: STORYBOOK_LAYERS });
const SPOTS = 3000;
const spots = Array.from({ length: SPOTS }, (_, index): Vec3 => {
  const height = 1 - (2 * (index + 0.5)) / SPOTS;
  const flat = Math.sqrt(1 - height * height);
  return [flat * Math.cos(index * 2.399963), height, flat * Math.sin(index * 2.399963)];
});
const NURSERY = { apart: 5.4, away: 13, own: 0.1 } as const;
const THICKET_SEEN = { searched: 70, within: 7, away: 13 } as const;
const woods = createWoods(planet, { isClear: () => true, pathMetres: () => REACH_OF_GROUND });

async function setTheStage() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize } });
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message));
  const shadeMap = createTreeShadeMap(device);
  const world = createWorldResources(device, planet, FRAME.floats * 4, createAtmosphereLuts(device), [createSandPass(device)], createWindTexture(device), shadeMap, createPassingShadeMaps(device), createGroundMap([], []).texels);
  const terrain = createTerrainPass(device, world, createGroundLayers(device, createCloudNoise(device, SEED)), planet);
  const shelf = createWoodShelf(device);
  hurried(shelf.fill());
  const painted = (from: PlanetWoods) => ({
    pass: createWoodPass(device, world, planet, shelf, from, { grit: bakeGrit(device), lumps: bakeLumps(device) }),
    shade: createTreeShadePass(device, shadeMap, { fill: function* () {}, isFull: () => true, partsOf: () => NO_PARTS, draw: () => 0 }, createWoodShade(device, shadeMap, shelf, from)),
  });
  const painters = { woods: painted(woods), nursery: painted(inNursery) };
  device.queue.writeBuffer(world.casters, 0, new Float32Array(CASTER_FLOATS));
  await compiled(device);
  return { device, world, terrain, painters, errors };
}

function placeIn({ wood, metresIn }: Pick<Sight, 'wood' | 'metresIn'>): Vec3 {
  const misses = (up: Vec3): number => Math.abs(HABITAT[wood].inside!(countryAt(up, planet.recipe.shape.radius, SEED)) - metresIn) + (woods.thickness(up) > 0.4 ? 0 : 1000);
  return spots.reduce((best, up) => (misses(up) < misses(best) ? up : best));
}

function thickestNear(up: Vec3): Vec3 {
  const { radius } = planet.recipe.shape;
  const bushes = woods.plotsNear(up, THICKET_SEEN.searched).flatMap((plot) => woods.plotAt(plot, 'standing').plants).filter(({ wood }) => wood === 'flowering thicket');
  const beside = (one: Vec3): number => bushes.filter((other) => distanceBetween(other.up, one) * radius < THICKET_SEEN.within).length;
  return bushes.reduce((best, { up: spot }) => (beside(spot) > beside(best) ? spot : best), up);
}

function steppedBack(middle: Vec3): Vec3 {
  const { radius } = planet.recipe.shape;
  const [east, across] = [anyPerpendicular(middle), THICKET_SEEN.away / radius];
  const rises = (spot: Vec3): number => {
    const [x, y, z] = scale(spot, radius);
    return risesAt({ x, y, z });
  };
  return Array.from({ length: 24 }, (_, way) => normalize(add(middle, scale(rotateAround(east, middle, way * 0.2618), across)))).reduce((best, spot) => (rises(spot) < rises(best) ? spot : best));
}

function nurseryAt(up: Vec3, forward: Vec3, side: Vec3, kinds: readonly string[], away: number): Pick<PlanetWoods, 'isAround' | 'plotsNear' | 'grownAt'> {
  const { radius } = planet.recipe.shape;
  const plants = kinds.map((kind, index) => {
    const spot = normalize(add(scale(up, radius), add(scale(forward, away + (index % 2) * 2), scale(side, (index - (kinds.length - 1) / 2) * NURSERY.apart * 0.62))));
    return { wood: 'flowering thicket' as const, kind, size: 1, wide: 1, full: 1, own: NURSERY.own, up: spot, foot: scale(spot, surfaceRadius(planet, spot)) };
  });
  return { isAround: () => true, plotsNear: () => [0], grownAt: (_, storey) => (storey === 'standing' ? { middle: scale(up, radius), reach: 60, plants } : undefined) };
}

function besideOak(up: Vec3, metres: number): { readonly up: Vec3; readonly forward: Vec3 } {
  woods.plotsNear(up, WOODS.reach.standing).forEach((plot) => woods.plotAt(plot, 'standing'));
  const oak = woods.fallenNear(scale(up, planet.recipe.shape.radius), WOODS.reach.standing)[0];
  if (!oak) throw new Error('No oak has fallen here.');
  const { middle, along } = woods.lyingOf(oak)!;
  const aside = normalize(add(cross(normalize(middle), along), scale(along, 0.5)));
  return { up: normalize(add(middle, scale(aside, metres))), forward: scale(aside, -1) };
}

let nursery: Pick<PlanetWoods, 'isAround' | 'plotsNear' | 'grownAt'> = woods;
const inNursery: PlanetWoods = { ...woods, isAround: (eye) => nursery.isAround(eye), plotsNear: (up, metres) => nursery.plotsNear(up, metres), grownAt: (plot, storey) => nursery.grownAt(plot, storey) };

let stage: ReturnType<typeof setTheStage> | undefined;

const wide = (half: number): number => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);
const shown = (light: number): number => 255 * (1 - Math.exp(-light * EXPOSURE)) ** (1 / 2.2);

export async function photograph({ metresUp, turn, pitch, beingAhead, beingBeside = 0, kinds = Object.keys(BUSHES), away = NURSERY.away, metresFromOak, ...place }: Sight, width: number, height: number): Promise<{ readonly png: string; readonly triangles: number; readonly errors: readonly string[]; readonly sown: number }> {
  const { device, world, terrain, painters, errors } = await (stage ??= setTheStage());
  const { pass: woodPass, shade } = painters[place.shows === 'nursery' ? 'nursery' : 'woods'];
  const middle = place.shows === 'thicket' ? thickestNear(placeIn(place)) : undefined;
  const oak = metresFromOak === undefined ? undefined : besideOak(placeIn(place), metresFromOak);
  const up = middle ? steppedBack(middle) : (oak?.up ?? placeIn(place));
  const east = anyPerpendicular(up);
  const north = normalize([up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]]);
  const camera = scale(up, surfaceRadius(planet, up) + metresUp);
  const flatWay = middle ? normalize(tangentPart(sub(middle, up), up)) : oak?.forward ?? add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
  const forward = normalize(add(flatWay, scale(up, Math.tan(pitch))));
  const side = normalize([forward[1] * up[2] - forward[2] * up[1], forward[2] * up[0] - forward[0] * up[2], forward[0] * up[1] - forward[1] * up[0]]);
  if (place.shows === 'nursery') nursery = nurseryAt(up, flatWay, side, kinds, away);
  const { frame, viewProjection } = bareSight({ camera, forward, up, aspect: width / height, size: [width, height], seed: SEED });
  const sun = [...frame.subarray(FRAME.offsets.sun!, FRAME.offsets.sun! + 3)] as unknown as Vec3;
  if (beingAhead !== undefined) {
    const stands = normalize(add(camera, add(scale(flatWay, beingAhead), scale(side, beingBeside))));
    frame.set(scale(stands, surfaceRadius(planet, stands)), FRAME.offsets.walker!);
  }
  device.queue.writeBuffer(world.frame, 0, frame);
  world.ground.attend(camera);
  const plots = (['standing', 'low'] as const).flatMap((storey) => woods.plotsNear(up, WOODS.reach[storey]).map((plot) => woods.plotAt(plot, storey)));
  woodPass.sort({ camera, viewProjection, detail: 1 });
  const color = device.createTexture({ size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT });
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const into = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const encoder = device.createCommandEncoder();
  shade.renew(encoder, [], { around: camera, sun, lens: camera, pixelAngle: pixelAngle(viewProjection, height) });
  const stirring = encoder.beginComputePass();
  woodPass.stir(stirring);
  stirring.end();
  const pass = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), clearValue: [1.6, 2.1, 2.6, 1], loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
  const triangles = woodPass.draw(pass);
  terrain.draw(pass, camera, sidePlanes(viewProjection), new Float32Array(GIANT_PRINT_FLOATS));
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
