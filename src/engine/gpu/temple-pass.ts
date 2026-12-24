/** @central Draws the temples on the stair rocks. The outside of each is drawn from afar; its hall is built in small chores once the eye comes near a temple, one a frame, and drawn only from close by, so it costs nothing anywhere else. The stained glass is painted once, before the first temple is drawn. TEMPLES_SEEN holds the distances. */
import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { type HallWork, hallWork } from '../mesh/temple-hall.ts';
import { templeShell } from '../mesh/temple-shell.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { Rock } from '../world/rocks.ts';
import { GLASS_PICTURES } from '../world/shrine.ts';
import { CARVED_STAIR } from '../world/stair-rock.ts';
import { renderPipeline } from './late-pipeline.ts';
import { workVertexBuffer } from './mountain-works-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { STAINED_GLASS, STAINED_GLASS_WGSL } from './shaders/stained-glass.wgsl.ts';
import { templeWgsl } from './shaders/temple.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const TEMPLES_SEEN = { within: 460, reach: 16, middle: 6, buildsWithin: 150, hallWithin: 65 } as const;
const GLASS_FORMAT = 'rgba8unorm-srgb';

export interface TemplePass {
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

function stainedGlass(device: GPUDevice, sampler: GPUSampler): { readonly texture: GPUTexture; readonly paint: () => void } {
  const { size: [width, height], sizes } = STAINED_GLASS;
  const label = 'stained glass';
  const texture = device.createTexture({ label, size: [width, height, GLASS_PICTURES.length], mipLevelCount: sizes, format: GLASS_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const module = device.createShaderModule({ label, code: STAINED_GLASS_WGSL });
  const vertex = { module, entryPoint: 'paneVertex' };
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} }] });
  const painted = GLASS_PICTURES.map((_, picture) => renderPipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [] }), vertex, fragment: { module, entryPoint: 'paneFragment', constants: { PICTURE: picture }, targets: [{ format: GLASS_FORMAT }] } }));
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

export function createTemplePass(device: GPUDevice, world: WorldResources, seed: number, rocks: readonly Rock[], placed: GPUBuffer): TemplePass {
  const label = 'temples';
  const middles = rocks.filter(({ kind }) => kind === 'temple').map(({ foot, up }): Vec3 => add(foot, scale(up, CARVED_STAIR.tall + TEMPLES_SEEN.middle)));
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const glass = stainedGlass(device, sampler);
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    ],
  });
  const module = device.createShaderModule({ label, code: templeWgsl(seed) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'templeVertex', buffers: [workVertexBuffer] },
    fragment: { module, entryPoint: 'templeFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: placed } }, { binding: 1, resource: glass.texture.createView({ dimension: '2d-array' }) }, { binding: 2, resource: sampler }] });
  const filled = (data: Float32Array<ArrayBuffer>): { readonly buffer: GPUBuffer; readonly count: number } => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return { buffer, count: data.length / WORK_VERTEX_FLOATS };
  };
  const shell = middles.length > 0 ? filled(templeShell((front, height, side) => [front, height, side])) : undefined;
  let building: HallWork | undefined;
  let built = 0;
  let inside: ReturnType<typeof filled> | undefined;
  const buildSome = (nearest: number): void => {
    if (inside || nearest > TEMPLES_SEEN.buildsWithin) return;
    building ??= hallWork();
    const until = nearest < TEMPLES_SEEN.hallWithin ? building.chores.length : built + 1;
    while (built < until) building.chores[built++]!();
    if (built < building.chores.length) return;
    inside = filled(building.finished());
    building = undefined;
  };
  return {
    draw: (pass, view) => {
      if (!shell) return 0;
      const metres = middles.map((middle) => distanceBetween(middle, view.camera));
      buildSome(Math.min(...metres, view.revealing ? TEMPLES_SEEN.buildsWithin : Infinity));
      const planes = sidePlanes(view.viewProjection);
      const shown = middles.flatMap((middle, index) => (metres[index]! < TEMPLES_SEEN.within && sphereTouches(planes, middle, TEMPLES_SEEN.reach) && isOverHorizon(view.camera, middle, TEMPLES_SEEN.reach) ? [index] : []));
      if (shown.length === 0) return 0;
      glass.paint();
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      let points = 0;
      for (const { buffer, count, within } of [...(inside ? [{ ...inside, within: TEMPLES_SEEN.hallWithin }] : []), { ...shell, within: TEMPLES_SEEN.within }]) {
        pass.setVertexBuffer(0, buffer);
        for (const index of shown) {
          if (metres[index]! > within) continue;
          pass.draw(count, 1, 0, index);
          points += count;
        }
      }
      return points / 3;
    },
  };
}
