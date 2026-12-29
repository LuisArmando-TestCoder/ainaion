/** @central Keeps the map of sunlight in the air of the great hall. It is drawn anew only once the sun has turned far enough to be seen, so the haze costs a look into a picture instead of a search for the window at every step. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { add, cross, dot, normalize, type Vec3 } from '../math/vec3.ts';
import { inShrine, type Shrine } from '../world/shrine.ts';
import { computePipeline, shaderOf } from './late-pipeline.ts';
import { sunShaftsWgsl } from './shaders/hall-shafts.wgsl.ts';
import { SHAFT_MAP_FORMAT, SUN_SHAFTS } from './shaders/temple-light.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

const FLOATS = 12;
const LAYERS = 2;

export interface HallGlass {
  readonly pictures: GPUTextureView;
  readonly sampler: GPUSampler;
  readonly numbers: GPUBuffer;
}

export interface SunShafts {
  readonly lens: GPUBuffer;
  readonly map: GPUTextureView;
  readonly follow: (pass: GPUComputePassEncoder, shrine: Shrine, sun: Vec3) => void;
}

export function shaftLens(sun: Vec3): Float32Array<ArrayBuffer> {
  const right = normalize(cross(sun, Math.abs(sun[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  return new Float32Array([...sun, 0, ...right, 0, ...cross(right, sun), 0]);
}

export function createSunShafts(device: GPUDevice, world: WorldResources, plan: PlanetPlan, { pictures, sampler, numbers }: HallGlass): SunShafts {
  const label = 'hall shafts';
  const visibility = GPUShaderStage.COMPUTE;
  const lens = device.createBuffer({ label, size: FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const map = device.createTexture({ label, size: [SUN_SHAFTS.size, SUN_SHAFTS.size, LAYERS], format: SHAFT_MAP_FORMAT, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView({ dimension: '2d-array' });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 1, visibility, texture: { viewDimension: '2d-array' } },
      { binding: 2, visibility, sampler: {} },
      { binding: 3, visibility, buffer: {} },
      { binding: 5, visibility, buffer: {} },
      { binding: 7, visibility, storageTexture: { format: SHAFT_MAP_FORMAT, viewDimension: '2d-array' } },
    ],
  });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 1, resource: pictures }, { binding: 2, resource: sampler }, { binding: 3, resource: { buffer: numbers } }, { binding: 5, resource: { buffer: lens } }, { binding: 7, resource: map }] });
  const pipeline = computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }), compute: { module: shaderOf(device, { label, code: sunShaftsWgsl(plan) }), entryPoint: 'drawShafts' } });
  let drawnFor: Vec3 | undefined;
  return {
    lens,
    map,
    follow: (pass, shrine, sun) => {
      const inHall = normalize(inShrine(shrine, add(shrine.floor, sun)));
      if (drawnFor && dot(drawnFor, inHall) > Math.cos(SUN_SHAFTS.redrawnAfterTurn)) return;
      drawnFor = inHall;
      device.queue.writeBuffer(lens, 0, shaftLens(inHall));
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.dispatchWorkgroups(SUN_SHAFTS.size / SUN_SHAFTS.group, SUN_SHAFTS.size / SUN_SHAFTS.group);
    },
  };
}
