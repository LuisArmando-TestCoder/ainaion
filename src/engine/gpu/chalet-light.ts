/** @central Bakes the light of a chalet where it stands: a grid of points through the house, worked out in a few rounds, one slice of the house to each picture, so the frame it happens in never feels it. What holds the light back and what burns comes from world/chalet/chalet-light.ts. */
import type { Vec3 } from '../math/vec3.ts';
import { type Chalet, CHALET_LIGHT, lampsOf, lightBoxes, lightRoom, walksOf } from '../world/chalet/index.ts';
import { computePipeline, shaderOf } from './late-pipeline.ts';
import { CHALET_LIGHT_WGSL, CHALET_ROOM, LIGHT_KINDS, ROOM_LIGHT } from './shaders/chalet-light.wgsl.ts';

const TURN_BYTES = 256;

const LIT_SLOT = 7;
const ROUNDS_BACK = 2;

export interface ChaletLight {
  readonly room: GPUBuffer;
  readonly sampler: GPUSampler;
  readonly views: readonly GPUTextureView[];
  readonly bakeSome: () => boolean;
}

type Lit = Pick<Chalet, 'foot' | 'up' | 'ahead' | 'aside' | 'house' | 'pieces'>;

function roomRow({ foot, up, ahead, aside, house }: Lit, boxes: number, lamps: number): ArrayBuffer {
  const { plan: { room, roof, loft, sill }, underAt } = house;
  const { low, high } = lightRoom(house);
  const size = high.map((value, axis) => value - low[axis]!) as unknown as Vec3;
  const row = new ArrayBuffer(CHALET_ROOM.floats * 4);
  new Float32Array(row).set([...low, CHALET_LIGHT.apart, ...size, 0, ...foot, 1, ...ahead, 0, ...up, 0, ...aside, 0, room.back, room.front, room.half, -sill, underAt(0), roof.steep, loft.floor, loft.front]);
  new Float32Array(row).set(walksOf(house).flatMap(({ from, to }) => [...from, 0, ...to, 0]), CHALET_ROOM.walks);
  new Uint32Array(row).set([boxes, lamps, 0, 0], CHALET_ROOM.counts);
  return row;
}

export function createChaletLight(device: GPUDevice, chalet: Lit): ChaletLight {
  const label = 'chalet light';
  const boxes = lightBoxes(chalet);
  const lamps = lampsOf(chalet);
  const { low, high } = lightRoom(chalet.house);
  const cells = high.map((value, axis) => Math.ceil((value - low[axis]!) / CHALET_LIGHT.apart)) as unknown as Vec3;
  const slices = Math.ceil(cells[2] / ROOM_LIGHT.workgroup);
  const filled = (data: ArrayBuffer | Float32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const slabs = new Float32Array(CHALET_LIGHT.most * 12);
  boxes.forEach(({ at, half, ahead, up }, index) => slabs.set([...at, half[0], ...ahead, half[1], ...up, half[2]], index * 12));
  const turns = new Uint32Array((ROOM_LIGHT.rounds * slices * TURN_BYTES) / 4);
  for (let round = 0; round < ROOM_LIGHT.rounds; round++) for (let slice = 0; slice < slices; slice++) turns.set([slice * ROOM_LIGHT.workgroup, round], ((round * slices + slice) * TURN_BYTES) / 4);
  const room = filled(roomRow(chalet, boxes.length, lamps.length), GPUBufferUsage.UNIFORM);
  const [slabStore, burners, turnStore] = [
    filled(slabs, GPUBufferUsage.STORAGE),
    filled(new Float32Array(lamps.flatMap(({ at, power, burns }) => [...at, power, burns === 'always' ? 1 : 0, 0, 0, 0])), GPUBufferUsage.STORAGE),
    filled(turns.buffer, GPUBufferUsage.UNIFORM),
  ];
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear' });
  const kept = (): readonly GPUTextureView[] => LIGHT_KINDS.map((kind) => device.createTexture({ label: `${kind} in the chalet`, size: [...cells], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView());
  const sides = [kept(), kept()] as const;
  const COMPUTE = GPUShaderStage.COMPUTE;
  const layout = device.createBindGroupLayout({ label, entries: [
    { binding: 0, visibility: COMPUTE, buffer: { type: 'uniform' } },
    ...[1, 2].map((binding): GPUBindGroupLayoutEntry => ({ binding, visibility: COMPUTE, buffer: { type: 'read-only-storage' } })),
    { binding: 3, visibility: COMPUTE, sampler: { type: 'filtering' } },
    ...LIGHT_KINDS.map((_, index): GPUBindGroupLayoutEntry => ({ binding: 4 + index, visibility: COMPUTE, texture: { sampleType: 'float', viewDimension: '3d' } })),
    ...LIGHT_KINDS.map((_, index): GPUBindGroupLayoutEntry => ({ binding: 8 + index, visibility: COMPUTE, storageTexture: { access: 'write-only', format: 'rgba16float', viewDimension: '3d' } })),
    { binding: 12, visibility: COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 8 } },
  ] });
  const program = computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: shaderOf(device, { label, code: CHALET_LIGHT_WGSL }), entryPoint: 'main' } });
  const groups = sides.map((before, side) => device.createBindGroup({ label, layout, entries: [
    { binding: 0, resource: { buffer: room } }, { binding: 1, resource: { buffer: slabStore } }, { binding: 2, resource: { buffer: burners } }, { binding: 3, resource: sampler },
    ...before.map((resource, index) => ({ binding: 4 + index, resource })),
    ...sides[1 - side]!.map((resource, index) => ({ binding: 8 + index, resource })),
    { binding: 12, resource: { buffer: turnStore, size: 8 } },
  ] }));
  let done = 0;
  return {
    room,
    sampler,
    views: sides[0],
    bakeSome: () => {
      if (done === ROOM_LIGHT.rounds * slices) return true;
      const encoder = device.createCommandEncoder({ label });
      const pass = encoder.beginComputePass({ label });
      pass.setPipeline(program.now);
      pass.setBindGroup(0, groups[Math.floor(done / slices) % 2]!, [done * TURN_BYTES]);
      pass.dispatchWorkgroups(Math.ceil(cells[0] / ROOM_LIGHT.workgroup), Math.ceil(cells[1] / ROOM_LIGHT.workgroup), 1);
      pass.end();
      device.queue.submit([encoder.finish()]);
      done += 1;
      if (done === ROUNDS_BACK * slices) device.queue.writeBuffer(room, LIT_SLOT * 4, new Float32Array([1]));
      return false;
    },
  };
}
