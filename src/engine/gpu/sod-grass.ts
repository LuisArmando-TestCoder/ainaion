/** @central The meadow's own grass on ground that is laid in sods. Whoever has such ground gives the weather it lies in and tells, whenever grass is sown, which `SodLawn` lies there now: the buffer of its sods and the field that finds the runs near a being. The programs are made once, before there is any lawn, so they have compiled by the time one is laid. It gets back the very layers that grow on the open meadows, to be sown, culled and drawn with everything else that grows. `sparing` leaves out the layer that only the nearest eyes can tell, for pictures in a mirror. */
import { SODS } from '../mesh/strewn/sods.ts';
import { GRASS_LAYERS, layoutOf } from '../world/grass-field.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { createSodGrassPass } from './grass-pass.ts';
import type { GrassPass, Shown } from './scattered-pass.ts';
import type { Weather } from './shaders/grass-soils.wgsl.ts';
import type { SodField } from './sower.ts';
import type { WorldResources } from './world-resources.ts';

export interface SodGround {
  readonly plan: PlanetPlan;
  readonly weather: Weather;
  readonly air?: Shown;
}

export interface SodLawn extends SodField {
  readonly group: GPUBindGroup;
}

export interface SodGrass {
  readonly layers: readonly GrassPass[];
  readonly sparing: readonly GrassPass[];
}

export const sodReach = (radius: number): number => Math.max(...GRASS_LAYERS.map((layer) => layoutOf(layer, radius).reachMetres));

export const createSodLayout = (device: GPUDevice): GPUBindGroupLayout =>
  device.createBindGroupLayout({ label: 'sods', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }] });

export function layOnCard(device: GPUDevice, label: string, layout: GPUBindGroupLayout, rows: ArrayBuffer): GPUBindGroup {
  const buffer = device.createBuffer({ label, size: Math.max(rows.byteLength, SODS.bytes), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, rows);
  return device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
}

export function createSodGrass(device: GPUDevice, world: WorldResources, ground: SodGround, layout: GPUBindGroupLayout, lawnNow: () => SodLawn): SodGrass {
  const sods: Shown = { layout, get group() { return lawnNow().group; } };
  const grown = GRASS_LAYERS.map((layer) => ({ layer, pass: createSodGrassPass(device, world, ground, layer, sods, lawnNow) }));
  return { layers: grown.map(({ pass }) => pass), sparing: grown.filter(({ layer }) => !layer.isSpared).map(({ pass }) => pass) };
}
