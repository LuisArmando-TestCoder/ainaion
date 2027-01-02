/** @central Draws the temple on the great mountain in four parts, each by its own distance: the masses of the hall and of the courts from afar, their carved and painted trim once the eye comes near, and the inside of the hall from close by. The courts and their long stairway are cut into slices, and every slice is judged by its own measured ball, so the lowest steps stay while any of them shows in any picture. The trim and the inside are built in small chores, one a frame, while someone climbs the stairway, so walking in never stalls the picture. The stained glass is painted once, before the temple is first drawn. TEMPLES_SEEN holds the distances. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { add, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { slicedAlong, type Standing, standingBall } from '../mesh/measured.ts';
import type { GiantSkin } from '../mesh/giant-statue.ts';
import { RAISED, type Raise, type RaiseAsk, type RaisedName, type RaisedPart } from '../mesh/raised.ts';
import { PACKED_WORK_BYTES, type PackedWork, packedWork } from '../mesh/packed-work.ts';
import { templeStones } from '../mesh/temple-stones.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { hallOutlook } from '../world/hall-outlook.ts';
import { seenBy } from '../world/in-view.ts';
import { OPEN_SPACE, type ScreenRegion, WHOLE_SCREEN } from '../world/portal.ts';
import { glassPictures } from '../world/shrine.ts';
import type { Medusa } from '../world/medusa.ts';
import type { Drape } from '../world/hangings.ts';
import type { Temple } from '../world/temple.ts';
import { computePipeline, renderPipeline, shaderOf } from './late-pipeline.ts';
import type { TempleMasses } from './mountain-works-pass.ts';
import { ROCK_INSTANCE_FLOATS } from './rock-lists.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { STAINED_GLASS, STAINED_GLASS_WGSL } from './shaders/stained-glass.wgsl.ts';
import { hallDayWgsl } from './shaders/hall-day.wgsl.ts';
import { HALL_DAY_BYTES, hallNumbers } from './shaders/temple-light.wgsl.ts';
import { templeWgsl } from './shaders/temple.wgsl.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { createLaidWalls, laidVertexBuffer } from './laid-walls.ts';
import type { IndexWall } from '../mesh/laid-cells.ts';
import { mirroredBy } from './salt-mirror.ts';
import { createHallAir, type HallAir } from './hall-air.ts';
import { createSunShafts } from './hall-shafts.ts';
import { createHallVeils } from './hall-veils.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const TEMPLES_SEEN = { within: 620, depthFirstWithin: 70, buildsWithin: 190, trimWithin: 125, hallWithin: 85, sway: 0.02 } as const;
const GLASS_FORMAT = 'rgba8unorm-srgb';

const PACKED_VERTEX_BUFFER: GPUVertexBufferLayout = {
  arrayStride: PACKED_WORK_BYTES,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'snorm16x2' }, { shaderLocation: 2, offset: 20, format: 'unorm16x4' }],
};

type TempleWork = Exclude<RaisedName, 'sanctuary' | 'loneTree' | 'feltTemple'>;

interface CardMesh {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly format: GPUIndexFormat;
  readonly count: number;
}

interface TemplePart extends CardMesh {
  readonly index: number;
  readonly middle: Vec3;
  readonly reach: number;
  readonly within: number;
}

export interface TemplePass {
  readonly air: HallAir;
  readonly light: (pass: GPUComputePassEncoder, view: FrameView) => void;
  readonly outlook: (view: FrameView) => ScreenRegion | null;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView, outlook: ScreenRegion | null) => number;
}

function stainedGlass(device: GPUDevice, sampler: GPUSampler): { readonly texture: GPUTexture; readonly paint: () => void } {
  const { size: [width, height], sizes } = STAINED_GLASS;
  const label = 'stained glass';
  const texture = device.createTexture({ label, size: [width, height, glassPictures.length], mipLevelCount: sizes, format: GLASS_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const module = shaderOf(device, { label, code: STAINED_GLASS_WGSL });
  const vertex = { module, entryPoint: 'paneVertex' };
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} }] });
  const painted = glassPictures.map((_, picture) => renderPipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [] }), vertex, fragment: { module, entryPoint: 'paneFragment', constants: { PICTURE: picture }, targets: [{ format: GLASS_FORMAT }] } }));
  const halved = renderPipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), vertex, fragment: { module, entryPoint: 'halfFragment', targets: [{ format: GLASS_FORMAT }] } });
  const viewOf = (picture: number, level: number): GPUTextureView => texture.createView({ dimension: '2d', baseArrayLayer: picture, arrayLayerCount: 1, baseMipLevel: level, mipLevelCount: 1 });
  let isPainted = false;
  return {
    texture,
    paint: () => {
      if (isPainted) return;
      const encoder = device.createCommandEncoder({ label });
      const cover = (view: GPUTextureView, pipeline: GPURenderPipeline, group?: GPUBindGroup): void => {
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(pipeline);
        if (group) pass.setBindGroup(0, group);
        pass.draw(3);
        pass.end();
      };
      painted.forEach(({ now }, picture) => {
        cover(viewOf(picture, 0), now);
        for (let level = 1; level < sizes; level++) cover(viewOf(picture, level), halved.now, device.createBindGroup({ layout, entries: [{ binding: 0, resource: viewOf(picture, level - 1) }, { binding: 1, resource: sampler }] }));
      });
      device.queue.submit([encoder.finish()]);
      isPainted = true;
    },
  };
}

export function createTemplePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, temple: (Temple & TempleMasses & { readonly cloths: readonly Drape[] }) | undefined, giant: GiantSkin, medusas: readonly Medusa[], { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>, raise: Raise, indexWall?: IndexWall): TemplePass {
  const label = 'temples';
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const glass = stainedGlass(device, sampler);
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 6, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 8, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 9, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
      { binding: 10, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      { binding: 11, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
    ],
  });
  const module = shaderOf(device, { label, code: templeWgsl(plan) });
  const drawnBy = (name: string, entryPoint: string, writeMask: GPUColorWriteFlags) => renderPipeline(device, {
    label: name,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'templeVertex', buffers: [PACKED_VERTEX_BUFFER] },
    fragment: { module, entryPoint, targets: [{ format: SCENE_FORMAT, writeMask }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater-equal' },
  });
  const pipeline = drawnBy(label, 'templeFragment', GPUColorWrite.ALL);
  const depthFirst = drawnBy('temple depths', 'templeDepth', 0);
  const stones = renderPipeline(device, {
    label: 'temple stones',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'laidVertex', buffers: [laidVertexBuffer] },
    fragment: { module, entryPoint: 'templeFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const rows = new Float32Array(2 * ROCK_INSTANCE_FLOATS);
  if (temple) {
    rows.set([...temple.shrine.floor, 1, ...temple.shrine.front, 0]);
    rows.set([...temple.foot, 1, ...temple.ahead, 1], ROCK_INSTANCE_FLOATS);
  }
  const placed = device.createBuffer({ label, size: rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(placed, 0, rows);
  const day = device.createBuffer({ label: 'hall daylight', size: HALL_DAY_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE });
  const dayLayout = device.createBindGroupLayout({ label: 'hall daylight', entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }] });
  const daylight = computePipeline(device, { label: 'hall daylight', layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, dayLayout] }), compute: { module: shaderOf(device, { label: 'hall daylight', code: hallDayWgsl(plan) }), entryPoint: 'hallDaylight' } });
  const known = hallNumbers();
  const numbers = device.createBuffer({ label: 'temple numbers', size: known.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(numbers, 0, known);
  const pictures = glass.texture.createView({ dimension: '2d-array' });
  const shafts = createSunShafts(device, world, plan, { pictures, sampler, numbers });
  const veils = createHallVeils(device, shafts.lens, medusas);
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: placed } }, { binding: 1, resource: pictures }, { binding: 2, resource: sampler }, { binding: 3, resource: { buffer: numbers } }, { binding: 4, resource: { buffer: day } }, { binding: 5, resource: { buffer: shafts.lens } }, { binding: 6, resource: shafts.map }, { binding: 8, resource: veils.map }, { binding: 9, resource: grit.createView() }, { binding: 10, resource: gritSampler(device) }, { binding: 11, resource: lumps.createView() }] });
  const dayGroup = device.createBindGroup({ label: 'hall daylight', layout: dayLayout, entries: [{ binding: 0, resource: { buffer: placed } }, { binding: 1, resource: { buffer: day } }] });
  const filled = ({ vertices: corners, indices: order }: PackedWork): CardMesh => {
    const vertices = device.createBuffer({ label, size: corners.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(vertices, 0, corners);
    const indices = device.createBuffer({ label, size: Math.ceil(order.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX, mappedAtCreation: true });
    new Uint8Array(indices.getMappedRange()).set(new Uint8Array(order.buffer));
    indices.unmap();
    return { vertices, indices, format: order instanceof Uint16Array ? 'uint16' : 'uint32', count: order.length };
  };
  if (!temple) return { air: createHallAir(device), light: () => {}, outlook: () => WHOLE_SCREEN, draw: () => 0 };
  const { shrine } = temple;
  const up = normalize(temple.foot);
  const aside = cross(temple.ahead, up);
  const stands: readonly Standing[] = [{ foot: shrine.floor, ahead: shrine.front }, { foot: temple.foot, ahead: temple.ahead }];
  const { sway, within, trimWithin, hallWithin, buildsWithin } = TEMPLES_SEEN;
  const held = (part: RaisedPart, index: number, until: number): TemplePart => ({ ...filled(part), index, within: until, middle: part.middle, reach: part.reach + sway });
  const standing = (data: Float32Array<ArrayBuffer>, index: number, until: number): TemplePart => held({ ...standingBall(data, WORK_VERTEX_FLOATS, stands[index]!), ...packedWork(data) }, index, until);
  const alongStair = (data: Float32Array<ArrayBuffer>, until: number): readonly TemplePart[] => slicedAlong(data, WORK_VERTEX_FLOATS, RAISED.slice).map((part) => standing(part, 1, until));
  const metresTo = ({ middle, reach }: TemplePart, eye: Vec3): number => distanceBetween(middle, eye) - reach;
  const hall = standing(temple.shell, 0, within);
  const courts = alongStair(temple.courts, within);
  const worldOf = ([x, y, z]: Vec3): Vec3 => add(temple.foot, add(scale(temple.ahead, x), add(scale(up, y), scale(aside, z))));
  const laid = createLaidWalls(device, [{ work: temple.foot, worldOf, faces: [templeStones(temple.courts)], row: 1 }], indexWall);
  const farStatue = standing(temple.statue, 1, within);
  const risen = new Map<RaisedName, readonly TemplePart[]>();
  const arrived: (() => void)[] = [];
  let isAsked = false;
  const askFor = (ask: RaiseAsk<TempleWork>, index: number, until: number): void => void raise(ask).then((parts) => {
    for (const part of parts) arrived.push(() => risen.set(ask.raises, [...(risen.get(ask.raises) ?? []), held(part, index, until)]));
  }, () => undefined);
  const askForAll = (): void => {
    isAsked = true;
    const { cloths, foot, up: upright, ahead, aside: across, treads, landings } = temple;
    const site = { foot, up: upright, ahead, aside: across, treads, landings, shrine };
    const skin = { levels: giant.levels, vertices: giant.vertices, indices: giant.indices };
    askFor({ raises: 'shellTrim', temple: site }, 0, trimWithin);
    askFor({ raises: 'hall', temple: site, skin, cloths }, 0, hallWithin);
    askFor({ raises: 'courtTrim', temple: site }, 1, trimWithin);
    askFor({ raises: 'gardenGiant', temple: site, skin }, 1, trimWithin);
    askFor({ raises: 'mossCushions', temple: site }, 1, trimWithin);
  };
  return {
    air: createHallAir(device, { shrine, sampler, day, lens: shafts.lens, map: shafts.map }),
    light: (pass, { camera, sun, medusas: poses }) => {
      const metres = distanceBetween(hall.middle, camera);
      if (metres > within) return;
      glass.paint();
      shafts.follow(pass, shrine, sun);
      veils.follow(pass, shrine, metres < hallWithin ? poses : []);
      pass.setPipeline(daylight.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, dayGroup);
      pass.dispatchWorkgroups(1);
    },
    outlook: ({ clip, camera, viewProjection }) => (risen.has('hall') && clip === OPEN_SPACE ? hallOutlook(shrine, camera, viewProjection) : WHOLE_SCREEN),
    draw: (pass, view, outlook) => {
      const metres = distanceBetween(hall.middle, view.camera);
      const nearest = Math.min(metres, ...courts.map((part) => metresTo(part, view.camera)));
      if (!isAsked && (view.revealing || nearest < buildsWithin)) askForAll();
      arrived.shift()?.();
      const sees = seenBy(view);
      const isShown = (part: TemplePart): boolean => (part.index === 0 || outlook !== null) && metresTo(part, view.camera) < part.within && sees(part.middle, part.reach);
      const hasNearStatue = risen.get('gardenGiant')?.some((part) => metresTo(part, view.camera) < trimWithin);
      const standsHere = (part: TemplePart, name: RaisedName): boolean => name !== 'hall' || metres < part.within;
      const near = [...risen].flatMap(([name, parts]) => parts.filter((part) => standsHere(part, name)));
      const shown = [...near, hall, ...courts, ...(hasNearStatue ? [] : [farStatue])].filter(isShown);
      if (shown.length === 0) return 0;
      glass.paint();
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      const drawAll = (): void => shown.forEach(({ vertices, indices, format, count, index }) => {
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, format);
        pass.drawIndexed(count, 1, 0, 0, index);
      });
      const isMirror = outlook === null || mirroredBy(view) !== undefined;
      if (!isMirror) pass.setPipeline(stones.now);
      const stood = isMirror ? 0 : laid.draw(pass, view);
      if (metres < TEMPLES_SEEN.depthFirstWithin) {
        pass.setPipeline(depthFirst.now);
        drawAll();
      }
      pass.setPipeline(pipeline.now);
      drawAll();
      return stood + shown.reduce((points, { count }) => points + count, 0) / 3;
    },
  };
}
