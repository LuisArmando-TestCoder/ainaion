/** @central What the medusas in the great hall do to its sunlight. Every body there is laid into a second map, seen along the sun just as the map of the shafts is, that keeps which colour its jelly lets through and how near to the sun it hangs. The haze, the floor and the walls look into that map, so light that has passed a medusa carries her colour on. Nothing is drawn, and nothing looks, while no medusa is in the hall. */
import { add, type Vec3 } from '../math/vec3.ts';
import { type Medusa, MEDUSA_KINDS, type MedusaKindName, type MedusaPose } from '../world/medusa.ts';
import { inShrine, SHRINE, type Shrine } from '../world/shrine.ts';
import { computePipeline, shaderOf } from './late-pipeline.ts';
import { HALL_VEILS_WGSL, VEIL } from './shaders/hall-veils.wgsl.ts';
import { HALL_VEILS, SHAFT_MAP_FORMAT, SUN_SHAFTS } from './shaders/temple-light.wgsl.ts';

const VEILED_FLAG_BYTES = 12;
const DIMMEST = 0.04;
const RIM_SHARE = 0.15;

export interface HallVeil {
  readonly at: Vec3;
  readonly axis: Vec3;
  readonly medusa: Medusa;
  readonly shown: number;
}

export interface HallVeils {
  readonly map: GPUTextureView;
  readonly follow: (pass: GPUComputePassEncoder, shrine: Shrine, medusas: readonly MedusaPose[]) => void;
}

export function throughJelly(kind: MedusaKindName): Vec3 {
  const { crown, veil, rim } = MEDUSA_KINDS[kind];
  const jelly = [0, 1, 2].map((channel) => (crown[channel]! + veil[channel]!) / 2 + rim[channel]! * RIM_SHARE);
  const brightest = Math.max(...jelly);
  return jelly.map((share) => Math.max(DIMMEST, share / brightest)) as unknown as Vec3;
}

function isInHall([ahead, height, aside]: Vec3): boolean {
  return Math.abs(ahead) < SHRINE.hall.front && height > 0 && height < SHRINE.well.tall && Math.abs(aside) < SHRINE.hall.side;
}

export function veilsIn(shrine: Shrine, shoal: readonly Medusa[], medusas: readonly MedusaPose[]): readonly HallVeil[] {
  return medusas
    .map(({ at, axis, presence = 0 }, slot) => ({ at: inShrine(shrine, at), axis: inShrine(shrine, add(shrine.floor, axis)), medusa: shoal[slot]!, shown: presence }))
    .filter(({ at, shown }) => shown > 0 && isInHall(at))
    .slice(0, HALL_VEILS.most);
}

export function packVeils(veils: readonly HallVeil[]): Float32Array<ArrayBuffer> {
  const packed = new Float32Array(4 + HALL_VEILS.most * VEIL.floats);
  packed[0] = veils.length;
  veils.forEach(({ at, axis, medusa: { kind, radius }, shown }, index) => {
    const { tall, armsLong } = MEDUSA_KINDS[kind];
    packed.set([...at, radius, ...axis, tall, ...throughJelly(kind), shown, armsLong, 0, 0, 0], 4 + index * VEIL.floats);
  });
  return packed;
}

export function createHallVeils(device: GPUDevice, lens: GPUBuffer, shoal: readonly Medusa[]): HallVeils {
  const label = 'hall veils';
  const visibility = GPUShaderStage.COMPUTE;
  const bodies = device.createBuffer({ label, size: 4 * (4 + HALL_VEILS.most * VEIL.floats), usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const map = device.createTexture({ label, size: [SUN_SHAFTS.size, SUN_SHAFTS.size], format: SHAFT_MAP_FORMAT, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility, buffer: {} }, { binding: 1, visibility, buffer: {} }, { binding: 2, visibility, storageTexture: { format: SHAFT_MAP_FORMAT } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: lens } }, { binding: 1, resource: { buffer: bodies } }, { binding: 2, resource: map }] });
  const pipeline = computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: shaderOf(device, { label, code: HALL_VEILS_WGSL }), entryPoint: 'layVeils' } });
  return {
    map,
    follow: (pass, shrine, medusas) => {
      const veils = veilsIn(shrine, shoal, medusas);
      device.queue.writeBuffer(lens, VEILED_FLAG_BYTES, new Float32Array([veils.length]));
      if (veils.length === 0) return;
      device.queue.writeBuffer(bodies, 0, packVeils(veils));
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(SUN_SHAFTS.size / SUN_SHAFTS.group, SUN_SHAFTS.size / SUN_SHAFTS.group);
    },
  };
}
