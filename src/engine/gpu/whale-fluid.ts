/** @central Runs the fluid of whale-fluid.wgsl.ts for every space whale. Each whale owns its textures and steps at a fixed pace, and the whales take turns, so no frame pays for more than its share. The nebula blends the last two states of the gas, which hides the pace. */
import type { Whale } from '../world/space-whale.ts';
import { WHALE_BONES, type WhaleBone } from '../world/whale-rig.ts';
import { packPushers, PUSHER_FLOATS } from '../world/whale-swim.ts';
import { WHALE_FLUID, whaleFluidWgsl } from './shaders/whale-fluid.wgsl.ts';
import { computePipeline, type Late, shaderOf } from './late-pipeline.ts';

export interface WhaleFluid {
  readonly step: (encoder: GPUCommandEncoder, seconds: number) => void;
  readonly settle: (seconds: number) => void;
  readonly layout: GPUBindGroupLayout;
  readonly gasOf: (whale: number) => GPUBindGroup;
}

interface Phase {
  readonly pipeline: Late<GPUComputePipeline>;
  readonly group: GPUBindGroup;
}

interface Tank {
  readonly pushers: GPUBuffer;
  readonly blend: GPUBuffer;
  readonly phasesFrom: readonly (readonly Phase[])[];
  readonly shown: readonly GPUBindGroup[];
  newest: 0 | 1;
  stepped: number;
}

const WORKGROUP = 4;
const FLOW: GPUTextureFormat = 'rgba16float';
const PRESSURE: GPUTextureFormat = 'r32float';
const SETTLE_SECONDS = 12;
const STAGES = ['advect', 'spin', 'push', 'squeeze', 'settle', 'relieve', 'carry'] as const;
type Stage = (typeof STAGES)[number];

export function createWhaleFluid(device: GPUDevice, bones: readonly WhaleBone[], whales: readonly Whale[]): WhaleFluid {
  const label = 'whale fluid';
  const [width, height, depthOrArrayLayers] = WHALE_FLUID.grid;
  const compute = GPUShaderStage.COMPUTE;
  const read = (sampleType: GPUTextureSampleType): GPUTextureBindingLayout => ({ sampleType, viewDimension: '3d' });
  const stepLayout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: compute, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: compute, texture: read('float') },
      { binding: 2, visibility: compute, storageTexture: { access: 'write-only', format: FLOW, viewDimension: '3d' } },
      { binding: 3, visibility: compute, texture: read('unfilterable-float') },
      { binding: 4, visibility: compute, storageTexture: { access: 'write-only', format: PRESSURE, viewDimension: '3d' } },
      { binding: 5, visibility: compute, sampler: { type: 'filtering' } },
      { binding: 6, visibility: compute, texture: read('float') },
    ],
  });
  const fragment = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: 'whale gas',
    entries: [
      { binding: 0, visibility: fragment, texture: read('float') },
      { binding: 1, visibility: fragment, texture: read('float') },
      { binding: 2, visibility: fragment, sampler: { type: 'filtering' } },
      { binding: 3, visibility: fragment, buffer: { type: 'uniform' } },
    ],
  });
  const module = shaderOf(device, { label, code: whaleFluidWgsl() });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [stepLayout] });
  const pipelines = Object.fromEntries(STAGES.map((entryPoint) => [entryPoint, computePipeline(device, { label: `${label} ${entryPoint}`, layout: pipelineLayout, compute: { module, entryPoint } })])) as Record<Stage, Late<GPUComputePipeline>>;
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });

  const texture = (format: GPUTextureFormat): GPUTextureView =>
    device.createTexture({ label, size: [width, height, depthOrArrayLayers], dimension: '3d', format, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const [spare, unused, unusedPressure] = [texture(FLOW), texture(FLOW), texture(PRESSURE)];
  const [carried, pushed] = [texture(FLOW), texture(FLOW)];

  const createTank = (): Tank => {
    const flow = texture(FLOW);
    const gases = [texture(FLOW), texture(FLOW)] as const;
    const pressures = [texture(PRESSURE), texture(PRESSURE)] as const;
    const pushers = device.createBuffer({ label, size: WHALE_BONES * PUSHER_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const blend = device.createBuffer({ label, size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const phase = (stage: Stage, flowIn: GPUTextureView, flowOut: GPUTextureView, other: GPUTextureView = unused, pressureIn: GPUTextureView = pressures[0], pressureOut: GPUTextureView = unusedPressure): Phase => ({
      pipeline: pipelines[stage],
      group: device.createBindGroup({
        label,
        layout: stepLayout,
        entries: [{ binding: 0, resource: { buffer: pushers } }, { binding: 1, resource: flowIn }, { binding: 2, resource: flowOut }, { binding: 3, resource: pressureIn }, { binding: 4, resource: pressureOut }, { binding: 5, resource: sampler }, { binding: 6, resource: other }],
      }),
    });
    const settling = Array.from({ length: WHALE_FLUID.pressurePasses }, (_, pass) => phase('settle', flow, carried, spare, pressures[pass % 2 === 0 ? 0 : 1], pressures[pass % 2 === 0 ? 1 : 0]));
    const flowing = [phase('advect', flow, carried), phase('spin', carried, spare), phase('push', carried, pushed, spare), phase('squeeze', pushed, spare), ...settling, phase('relieve', pushed, flow)];
    return {
      pushers,
      blend,
      phasesFrom: [0, 1].map((from) => [...flowing, phase('carry', flow, gases[1 - from]!, gases[from]!)]),
      shown: [0, 1].map((newest) => device.createBindGroup({ label: 'whale gas', layout, entries: [{ binding: 0, resource: gases[1 - newest]! }, { binding: 1, resource: gases[newest]! }, { binding: 2, resource: sampler }, { binding: 3, resource: { buffer: blend } }] })),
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
    const pass = encoder.beginComputePass({ label });
    for (const { pipeline, group } of tank.phasesFrom[tank.newest]!) {
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(width / WORKGROUP, height / WORKGROUP, depthOrArrayLayers / WORKGROUP);
    }
    pass.end();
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
