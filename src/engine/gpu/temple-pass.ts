/** @central Draws the temple on the great mountain in four parts, each by its own distance: the masses of the hall and of the courts from afar, their carved and painted trim once the eye comes near, and the inside of the hall from close by. The trim and the inside are built in small chores, one a frame, while someone climbs the stairway, so walking in never stalls the picture. The stained glass is painted once, before the temple is first drawn. TEMPLES_SEEN holds the distances. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { add, distanceBetween, scale } from '../math/vec3.ts';
import { courtTrim } from '../mesh/temple-courts.ts';
import { mossCushions } from '../mesh/temple-moss.ts';
import { GIANT_STATUE, gardenGiant, type GiantSkin } from '../mesh/giant-statue.ts';
import { type HallWork, hallWork } from '../mesh/temple-hall.ts';
import { shellTrim } from '../mesh/temple-shell.ts';
import { finished, WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { hallOutlook } from '../world/hall-outlook.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import { OPEN_SPACE, type ScreenRegion, WHOLE_SCREEN } from '../world/portal.ts';
import { glassPictures } from '../world/shrine.ts';
import type { Medusa } from '../world/medusa.ts';
import type { Drape } from '../world/hangings.ts';
import type { Temple } from '../world/temple.ts';
import { computePipeline, renderPipeline } from './late-pipeline.ts';
import { type TempleMasses, workVertexBuffer } from './mountain-works-pass.ts';
import { ROCK_INSTANCE_FLOATS } from './rock-lists.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { STAINED_GLASS, STAINED_GLASS_WGSL } from './shaders/stained-glass.wgsl.ts';
import { hallDayWgsl } from './shaders/hall-day.wgsl.ts';
import { HALL_DAY_BYTES, hallNumbers } from './shaders/temple-light.wgsl.ts';
import { templeWgsl } from './shaders/temple.wgsl.ts';
import { createHallAir, type HallAir } from './hall-air.ts';
import { createSunShafts } from './hall-shafts.ts';
import { createHallVeils } from './hall-veils.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const TEMPLES_SEEN = { within: 620, depthFirstWithin: 70, buildsWithin: 190, trimWithin: 125, hallWithin: 85, hall: { reach: 24, middle: 7 }, courts: { reach: 62, middle: 6 }, stair: { reach: 130 } } as const;
const GLASS_FORMAT = 'rgba8unorm-srgb';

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
  const module = device.createShaderModule({ label, code: STAINED_GLASS_WGSL });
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

export function createTemplePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, temple: (Temple & TempleMasses & { readonly cloths: readonly Drape[] }) | undefined, giant: GiantSkin, medusas: readonly Medusa[]): TemplePass {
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
    ],
  });
  const module = device.createShaderModule({ label, code: templeWgsl(plan) });
  const drawnBy = (name: string, entryPoint: string, writeMask: GPUColorWriteFlags) => renderPipeline(device, {
    label: name,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'templeVertex', buffers: [workVertexBuffer] },
    fragment: { module, entryPoint, targets: [{ format: SCENE_FORMAT, writeMask }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater-equal' },
  });
  const pipeline = drawnBy(label, 'templeFragment', GPUColorWrite.ALL);
  const depthFirst = drawnBy('temple depths', 'templeDepth', 0);
  const rows = new Float32Array(2 * ROCK_INSTANCE_FLOATS);
  if (temple) {
    rows.set([...temple.shrine.floor, 1, ...temple.shrine.front, 0]);
    rows.set([...temple.foot, 1, ...temple.ahead, 1], ROCK_INSTANCE_FLOATS);
  }
  const placed = device.createBuffer({ label, size: rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(placed, 0, rows);
  const day = device.createBuffer({ label: 'hall daylight', size: HALL_DAY_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.STORAGE });
  const dayLayout = device.createBindGroupLayout({ label: 'hall daylight', entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }] });
  const daylight = computePipeline(device, { label: 'hall daylight', layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, dayLayout] }), compute: { module: device.createShaderModule({ label: 'hall daylight', code: hallDayWgsl(plan) }), entryPoint: 'hallDaylight' } });
  const known = hallNumbers();
  const numbers = device.createBuffer({ label: 'temple numbers', size: known.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(numbers, 0, known);
  const pictures = glass.texture.createView({ dimension: '2d-array' });
  const shafts = createSunShafts(device, world, plan, { pictures, sampler, numbers });
  const veils = createHallVeils(device, shafts.lens, medusas);
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: placed } }, { binding: 1, resource: pictures }, { binding: 2, resource: sampler }, { binding: 3, resource: { buffer: numbers } }, { binding: 4, resource: { buffer: day } }, { binding: 5, resource: { buffer: shafts.lens } }, { binding: 6, resource: shafts.map }, { binding: 8, resource: veils.map }] });
  const dayGroup = device.createBindGroup({ label: 'hall daylight', layout: dayLayout, entries: [{ binding: 0, resource: { buffer: placed } }, { binding: 1, resource: { buffer: day } }] });
  const filled = (data: Float32Array<ArrayBuffer>): { readonly buffer: GPUBuffer; readonly count: number } => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return { buffer, count: data.length / WORK_VERTEX_FLOATS };
  };
  if (!temple) return { air: createHallAir(device), light: () => {}, outlook: () => WHOLE_SCREEN, draw: () => 0 };
  const { shrine, foot, up } = temple;
  const { hall, courts, stair } = TEMPLES_SEEN;
  const atHall = add(shrine.floor, scale(shrine.up, hall.middle));
  const atCourts = add(foot, scale(up, courts.middle));
  const masses = [{ ...filled(temple.shell), index: 0 }, { ...filled(temple.courts), index: 1 }];
  const farStatue = { ...filled(temple.statue), index: 1 };
  let nearStatue: typeof farStatue | undefined;
  const trims: { readonly buffer: GPUBuffer; readonly count: number; readonly index: number }[] = [];
  const trimWork = [(): void => void trims.push({ ...filled(shellTrim()), index: 0 }), (): void => void trims.push({ ...filled(courtTrim(temple)), index: 1 }), (): void => {
    const works = { data: [] };
    mossCushions(works, temple);
    trims.push({ ...filled(finished(works)), index: 1 });
  }, (): void => {
    nearStatue = { ...filled(gardenGiant(giant, GIANT_STATUE.near)), index: 1 };
  }];
  let building: HallWork | undefined;
  let built = 0;
  let inside: ReturnType<typeof filled> | undefined;
  const buildSome = (metres: number): void => {
    if (metres > TEMPLES_SEEN.buildsWithin) return;
    while (trimWork.length > 0) {
      trimWork.shift()!();
      if (metres > TEMPLES_SEEN.trimWithin) return;
    }
    if (inside) return;
    building ??= hallWork(giant, temple.cloths);
    const until = metres < TEMPLES_SEEN.hallWithin ? building.chores.length : built + 1;
    while (built < until) building.chores[built++]!();
    if (built < building.chores.length) return;
    inside = filled(building.finished());
    building = undefined;
  };
  return {
    air: createHallAir(device, { shrine, sampler, day, lens: shafts.lens, map: shafts.map }),
    light: (pass, { camera, sun, medusas: poses }) => {
      const metres = distanceBetween(atHall, camera);
      if (metres > TEMPLES_SEEN.within) return;
      glass.paint();
      shafts.follow(pass, shrine, sun);
      veils.follow(pass, shrine, metres < TEMPLES_SEEN.hallWithin ? poses : []);
      pass.setPipeline(daylight.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, dayGroup);
      pass.dispatchWorkgroups(1);
    },
    outlook: ({ clip, camera, viewProjection }) => (inside && clip === OPEN_SPACE ? hallOutlook(shrine, camera, viewProjection) : WHOLE_SCREEN),
    draw: (pass, view, outlook) => {
      const metres = distanceBetween(atHall, view.camera);
      const fromCourts = distanceBetween(atCourts, view.camera);
      buildSome(view.revealing ? Math.min(metres, TEMPLES_SEEN.buildsWithin) : metres);
      const planes = sidePlanes(view.viewProjection);
      const seesHall = metres < TEMPLES_SEEN.within && sphereTouches(planes, atHall, hall.reach) && isOverHorizon(view.camera, atHall, hall.reach);
      const seesCourts = outlook !== null && fromCourts < TEMPLES_SEEN.within && sphereTouches(planes, atCourts, stair.reach) && isOverHorizon(view.camera, atCourts, courts.reach);
      if (!seesHall && !seesCourts) return 0;
      glass.paint();
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      const parts = [...(inside && metres < TEMPLES_SEEN.hallWithin ? [{ ...inside, index: 0 }] : []), ...masses, (fromCourts < TEMPLES_SEEN.trimWithin && nearStatue) || farStatue, ...(fromCourts < TEMPLES_SEEN.trimWithin ? trims : [])];
      const shown = parts.filter(({ index }) => (index === 0 ? seesHall : seesCourts));
      const drawAll = (): void => shown.forEach(({ buffer, count, index }) => {
        pass.setVertexBuffer(0, buffer);
        pass.draw(count, 1, 0, index);
      });
      if (metres < TEMPLES_SEEN.depthFirstWithin) {
        pass.setPipeline(depthFirst.now);
        drawAll();
      }
      pass.setPipeline(pipeline.now);
      drawAll();
      return shown.reduce((points, { count }) => points + count, 0) / 3;
    },
  };
}
