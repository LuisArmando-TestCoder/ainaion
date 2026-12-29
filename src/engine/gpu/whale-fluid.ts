/** @central Runs the fluid of whale-fluid.wgsl.ts, on the box fluid of the engine, for every space whale. Each whale owns its textures and steps at a fixed pace, and the whales take turns, so no frame pays for more than its share. The nebula blends the last two states of the gas, which hides the pace. */
import type { Whale } from '../world/space-whale.ts';
import { WHALE_BONES, type WhaleBone } from '../world/whale-rig.ts';
import { packPushers, PUSHER_FLOATS } from '../world/whale-swim.ts';
import { WHALE_FLUID, whaleFluidWgsl } from './shaders/whale-fluid.wgsl.ts';
import { createBoxFluid, type FluidPhase } from './box-fluid.ts';

export interface WhaleFluid {
  readonly step: (encoder: GPUCommandEncoder, seconds: number) => void;
  readonly settle: (seconds: number) => void;
  readonly layout: GPUBindGroupLayout;
  readonly gasOf: (whale: number) => GPUBindGroup;
}

interface Tank {
  readonly pushers: GPUBuffer;
  readonly blend: GPUBuffer;
  readonly phasesFrom: readonly (readonly FluidPhase[])[];
  readonly shown: readonly GPUBindGroup[];
  newest: 0 | 1;
  stepped: number;
}

const SETTLE_SECONDS = 12;

export function createWhaleFluid(device: GPUDevice, bones: readonly WhaleBone[], whales: readonly Whale[]): WhaleFluid {
  const label = 'whale fluid';
  const { grid, pressurePasses } = WHALE_FLUID;
  const fluid = createBoxFluid(device, { label, code: whaleFluidWgsl(), grid, pressurePasses, moves: ['carry'] });
  const fragment = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: 'whale gas',
    entries: [
      { binding: 0, visibility: fragment, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 1, visibility: fragment, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 2, visibility: fragment, sampler: { type: 'filtering' } },
      { binding: 3, visibility: fragment, buffer: { type: 'uniform' } },
    ],
  });
  const createTank = (): Tank => {
    const gases = [fluid.texture(), fluid.texture()] as const;
    const pushers = device.createBuffer({ label, size: WHALE_BONES * PUSHER_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const blend = device.createBuffer({ label, size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const { flowing, moving } = fluid.tank(pushers);
    return {
      pushers,
      blend,
      phasesFrom: [0, 1].map((from) => [...flowing, moving('carry', gases[from]!, gases[1 - from]!)]),
      shown: [0, 1].map((newest) => device.createBindGroup({ label: 'whale gas', layout, entries: [{ binding: 0, resource: gases[1 - newest]! }, { binding: 1, resource: gases[newest]! }, { binding: 2, resource: fluid.sampler }, { binding: 3, resource: { buffer: blend } }] })),
      newest: 0,
      stepped: -1,
    };
  };
  const tanks = whales.map(createTank);
  const pushing = new Float32Array(WHALE_BONES * PUSHER_FLOATS);

  const stepTank = (encoder: GPUCommandEncoder, index: number, seconds: number): void => {
    const tank = tanks[index]!;
    packPushers(whales[index]!, bones, seconds, pushing);
    device.queue.writeBuffer(tank.pushers, 0, pushing);
    fluid.run(encoder, tank.phasesFrom[tank.newest]!);
    tank.newest = tank.newest === 0 ? 1 : 0;
  };
  const beatsAt = (seconds: number, index: number): number => seconds * WHALE_FLUID.stepsPerSecond + index / whales.length;

  return {
    layout,
    gasOf: (index) => tanks[index]!.shown[tanks[index]!.newest]!,
    step: (encoder, seconds) => {
      tanks.forEach((tank, index) => {
        const beats = beatsAt(seconds, index);
        const due = Math.floor(beats);
        if (due !== tank.stepped) stepTank(encoder, index, seconds);
        tank.stepped = due;
        device.queue.writeBuffer(tank.blend, 0, new Float32Array([beats - due, 0, 0, 0]));
      });
    },
    settle: (seconds) => {
      const steps = SETTLE_SECONDS * WHALE_FLUID.stepsPerSecond;
      for (let step = steps; step > 0; step--) {
        const encoder = device.createCommandEncoder({ label });
        const at = seconds - step / WHALE_FLUID.stepsPerSecond;
        tanks.forEach((_, index) => stepTank(encoder, index, at));
        device.queue.submit([encoder.finish()]);
      }
    },
  };
}
