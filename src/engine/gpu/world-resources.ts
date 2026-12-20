import type { Planet } from '../world/planet.ts';
import { CUBE_SIZE } from '../world/cell-cube.ts';
import type { AtmosphereLuts } from './atmosphere-luts.ts';
import { FOOTPRINT_SLOTS } from './shaders/terrain.wgsl.ts';

export interface WorldResources {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly frame: GPUBuffer;
  readonly footprints: GPUBuffer;
}

export function createWorldResources(device: GPUDevice, planet: Planet, frameBytes: number, luts: AtmosphereLuts): WorldResources {
  const frame = device.createBuffer({ label: 'frame', size: frameBytes, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const columns = device.createBuffer({ label: 'columns', size: planet.columns.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(columns, 0, planet.columns);
  const footprints = device.createBuffer({ label: 'footprints', size: FOOTPRINT_SLOTS * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const cellCube = device.createTexture({
    label: 'cell cube',
    size: [CUBE_SIZE, CUBE_SIZE, 6],
    format: 'r32uint',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture({ texture: cellCube }, planet.cellCube, { bytesPerRow: CUBE_SIZE * 4, rowsPerImage: CUBE_SIZE }, [CUBE_SIZE, CUBE_SIZE, 6]);
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: 'world',
    entries: [
      { binding: 0, visibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility, texture: { sampleType: 'uint', viewDimension: '2d-array' } },
      { binding: 3, visibility, buffer: { type: 'uniform' } },
      { binding: 4, visibility, texture: { sampleType: 'float' } },
      { binding: 5, visibility, texture: { sampleType: 'float' } },
      { binding: 6, visibility, sampler: { type: 'filtering' } },
    ],
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: frame } },
      { binding: 1, resource: { buffer: columns } },
      { binding: 2, resource: cellCube.createView({ dimension: '2d-array' }) },
      { binding: 3, resource: { buffer: footprints } },
      { binding: 4, resource: luts.transmittance.createView() },
      { binding: 5, resource: luts.multiScattering.createView() },
      { binding: 6, resource: luts.sampler },
    ],
  });
  return { layout, group, frame, footprints };
}
