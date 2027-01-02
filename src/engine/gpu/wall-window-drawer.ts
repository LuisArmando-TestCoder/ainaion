/** @central Draws the windows of the villages in the walls of the rift and of the hotels: their stone and the rooms behind them with the solid things, a village at a time and only those in sight, and, once the haze lies over the picture, the light that comes out of them. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import { WALL_WINDOW_FLOATS } from '../mesh/roots/wall-windows.ts';
import { type FrameFineness, WINDOW_FRAME, windowFrame } from '../mesh/roots/window-frame.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { WALL_VILLAGES } from '../world/roots/wall-villages.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { WALL_WINDOW_WGSL, WALL_WINDOWS, WINDOW_SHINE_WGSL } from './shaders/wall-windows.wgsl.ts';

export interface WallWindowDrawer {
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
  readonly drawShine: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => void;
}

interface Village {
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
}

const ADDED: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const FRAME_REACH = 3;

function villageOf(own: Float32Array, first: number): Village {
  const count = own.length / WALL_WINDOW_FLOATS;
  const spots = Array.from({ length: count }, (_, nth): Spot => [own[nth * WALL_WINDOW_FLOATS]!, own[nth * WALL_WINDOW_FLOATS + 1]!, own[nth * WALL_WINDOW_FLOATS + 2]!]);
  const centre = [0, 1, 2].map((axis) => spots.reduce((sum, spot) => sum + spot[axis]!, 0) / count) as unknown as Spot;
  return { centre, radius: Math.max(...spots.map((spot) => distanceBetween(spot, centre))), first, count };
}

export function villagesOf(rows: Float32Array): readonly Village[] {
  const every = WALL_VILLAGES.windows * WALL_WINDOW_FLOATS;
  return Array.from({ length: Math.ceil(rows.length / every) }, (_, village) => villageOf(rows.subarray(village * every, (village + 1) * every), village * WALL_VILLAGES.windows));
}

export function createWallWindowPipelines(device: GPUDevice, layout: GPUBindGroupLayout, screen: GPUBindGroupLayout) {
  const rowsAt: GPUVertexBufferLayout = { arrayStride: WALL_WINDOW_FLOATS * 4, stepMode: 'instance', attributes: [0, 1, 2].map((shaderLocation) => ({ shaderLocation, offset: shaderLocation * 16, format: 'float32x4' as const })) };
  const cornersAt: GPUVertexBufferLayout = { arrayStride: WINDOW_FRAME.floats * 4, attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }, { shaderLocation: 4, offset: 16, format: 'float32x3' }, { shaderLocation: 5, offset: 28, format: 'float32' }] };
  const stoneModule = shaderOf(device, { label: 'wall windows', code: WALL_WINDOW_WGSL });
  const shineModule = shaderOf(device, { label: 'window shine', code: WINDOW_SHINE_WGSL });
  return {
    stone: renderPipeline(device, {
      label: 'wall windows',
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module: stoneModule, entryPoint: 'frameVertex', buffers: [rowsAt, cornersAt] },
      fragment: { module: stoneModule, entryPoint: 'frameFragment', targets: [{ format: SCENE_FORMAT }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    }),
    shine: renderPipeline(device, {
      label: 'window shine',
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, screen] }),
      vertex: { module: shineModule, entryPoint: 'shineVertex', buffers: [rowsAt] },
      fragment: { module: shineModule, entryPoint: 'shineFragment', targets: [{ format: SCENE_FORMAT, blend: ADDED }] },
      primitive: { topology: 'triangle-list' },
    }),
  };
}

export function createWallWindowDrawer(device: GPUDevice, { stone, shine }: ReturnType<typeof createWallWindowPipelines>, space: RootSpace, inWalls: Float32Array<ArrayBuffer>, ofHotels: readonly Float32Array<ArrayBuffer>[]): WallWindowDrawer {
  const filled = (data: Float32Array<ArrayBuffer>): GPUBuffer => {
    const buffer = device.createBuffer({ label: 'wall windows', size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const bodyOf = (fineness: FrameFineness): { readonly body: GPUBuffer; readonly corners: number } => {
    const shape = windowFrame(fineness);
    return { body: filled(shape), corners: shape.length / WINDOW_FRAME.floats };
  };
  const [near, afar] = [bodyOf('near'), bodyOf('afar')];
  const rows = Float32Array.from([inWalls, ...ofHotels].flatMap((part) => [...part]));
  const laid = filled(rows);
  const villages = ofHotels.reduce<readonly Village[]>((before, own) => [...before, villageOf(own, before.reduce((sum, { count }) => sum + count, 0))], villagesOf(inWalls));
  const inSight = (eye: Spot, planes: readonly Plane[], reach: number): readonly Village[] => villages.filter(({ centre, radius }) => distanceBetween(centre, eye) - radius < WALL_WINDOWS.seen && sphereTouches(planes, space.worldOf(centre), radius + reach));
  return {
    draw: (pass, eye, planes) => {
      const seen = inSight(eye, planes, FRAME_REACH);
      if (!seen.length) return 0;
      pass.setPipeline(stone.now);
      pass.setVertexBuffer(0, laid);
      let triangles = 0;
      for (const { first, count, centre, radius } of seen) {
        const { body, corners } = distanceBetween(centre, eye) - radius < WINDOW_FRAME.near ? near : afar;
        pass.setVertexBuffer(1, body);
        pass.draw(corners, count, 0, first);
        triangles += (count * corners) / 3;
      }
      return triangles;
    },
    drawShine: (pass, eye, planes) => {
      const seen = inSight(eye, planes, WALL_WINDOWS.shines.reach);
      if (!seen.length) return;
      pass.setPipeline(shine.now);
      pass.setVertexBuffer(0, laid);
      for (const { first, count } of seen) pass.draw(6, count, 0, first);
    },
  };
}
