/** @central What anything that floats, grows or walks in the great hall needs to know of its sunlight: where the hall stands, how much daylight there is, and the map of the shafts. A world without a temple gets an empty hall, in which there is no light. */
import type { Shrine } from '../world/shrine.ts';
import { HALL_DAY_BYTES, SHAFT_MAP_FORMAT } from './shaders/temple-light.wgsl.ts';

const LENS_BYTES = 48;
const PLACE_FLOATS = 16;

export interface LitHall {
  readonly shrine: Shrine;
  readonly sampler: GPUSampler;
  readonly day: GPUBuffer;
  readonly lens: GPUBuffer;
  readonly map: GPUTextureView;
}

export interface HallAir {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
}

export function createHallAir(device: GPUDevice, hall?: LitHall): HallAir {
  const label = 'hall air';
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const unlit = (size: number): GPUBuffer => device.createBuffer({ label, size, usage: GPUBufferUsage.UNIFORM });
  const place = device.createBuffer({ label, size: PLACE_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  if (hall) {
    const { floor, front, up, side } = hall.shrine;
    device.queue.writeBuffer(place, 0, new Float32Array([...floor, 0, ...front, 0, ...up, 0, ...side, 0]));
  }
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility, buffer: {} },
      { binding: 2, visibility, sampler: {} },
      { binding: 4, visibility, buffer: {} },
      { binding: 5, visibility, buffer: {} },
      { binding: 6, visibility, texture: { viewDimension: '2d-array' } },
    ],
  });
  const group = device.createBindGroup({
    label,
    layout,
    entries: [
      { binding: 0, resource: { buffer: place } },
      { binding: 2, resource: hall?.sampler ?? device.createSampler({ label }) },
      { binding: 4, resource: { buffer: hall?.day ?? unlit(HALL_DAY_BYTES) } },
      { binding: 5, resource: { buffer: hall?.lens ?? unlit(LENS_BYTES) } },
      { binding: 6, resource: hall?.map ?? device.createTexture({ label, size: [1, 1, 2], format: SHAFT_MAP_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING }).createView({ dimension: '2d-array' }) },
    ],
  });
  return { layout, group };
}
