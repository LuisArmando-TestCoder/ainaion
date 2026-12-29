/** @central Runs the fluid of box-fluid.wgsl.ts on the graphics card. One BoxFluid holds the programs and the textures that every step may write over; each `tank` in it is the fluid round one body, with its own flow and pressure. Whoever moves something with the fluid adds stages of its own after the flow, and may bind more beside the pushers. */
import { computePipeline, type Late, shaderOf } from './late-pipeline.ts';
import type { Vec3 } from '../math/vec3.ts';

export const FLUID_BINDINGS = { pushers: 0, flowIn: 1, flowOut: 2, pressureIn: 3, pressureOut: 4, sampler: 5, otherIn: 6, beside: 7 } as const;

export interface FluidPhase {
  readonly pipeline: Late<GPUComputePipeline>;
  readonly group: GPUBindGroup;
}

export interface FluidTank {
  readonly flow: GPUTextureView;
  readonly flowing: readonly FluidPhase[];
  readonly moving: (stage: string, from: GPUTextureView, to: GPUTextureView) => FluidPhase;
}

export interface BoxFluid {
  readonly sampler: GPUSampler;
  readonly texture: () => GPUTextureView;
  readonly tank: (pushers: GPUBuffer, beside?: readonly GPUBindGroupEntry[]) => FluidTank;
  readonly run: (encoder: GPUCommandEncoder, phases: readonly FluidPhase[]) => void;
}

export interface BoxFluidAsked {
  readonly label: string;
  readonly code: string;
  readonly grid: Vec3;
  readonly pressurePasses: number;
  readonly moves?: readonly string[];
  readonly beside?: readonly GPUBindGroupLayoutEntry[];
}

interface Through {
  readonly from: GPUTextureView;
  readonly to: GPUTextureView;
  readonly other?: GPUTextureView;
  readonly pressureIn?: GPUTextureView;
  readonly pressureOut?: GPUTextureView;
}

const WORKGROUP = 4;
const FLOW: GPUTextureFormat = 'rgba16float';
const PRESSURE: GPUTextureFormat = 'r32float';
const FLOWS = ['advect', 'spin', 'push', 'squeeze', 'settle', 'relieve'] as const;

export function createBoxFluid(device: GPUDevice, { label, code, grid, pressurePasses, moves = [], beside = [] }: BoxFluidAsked): BoxFluid {
  const [width, height, depthOrArrayLayers] = grid;
  const visibility = GPUShaderStage.COMPUTE;
  const at = FLUID_BINDINGS;
  const read = (sampleType: GPUTextureSampleType): GPUTextureBindingLayout => ({ sampleType, viewDimension: '3d' });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: at.pushers, visibility, buffer: { type: 'read-only-storage' } },
      { binding: at.flowIn, visibility, texture: read('float') },
      { binding: at.flowOut, visibility, storageTexture: { access: 'write-only', format: FLOW, viewDimension: '3d' } },
      { binding: at.pressureIn, visibility, texture: read('unfilterable-float') },
      { binding: at.pressureOut, visibility, storageTexture: { access: 'write-only', format: PRESSURE, viewDimension: '3d' } },
      { binding: at.sampler, visibility, sampler: { type: 'filtering' } },
      { binding: at.otherIn, visibility, texture: read('float') },
      ...beside,
    ],
  });
  const module = shaderOf(device, { label, code });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const pipelines = new Map([...FLOWS, ...moves].map((entryPoint) => [entryPoint, computePipeline(device, { label: `${label} ${entryPoint}`, layout: pipelineLayout, compute: { module, entryPoint } })]));
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const textureOf = (format: GPUTextureFormat): GPUTextureView =>
    device.createTexture({ label, size: [width, height, depthOrArrayLayers], dimension: '3d', format, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const [spare, unused, unusedPressure] = [textureOf(FLOW), textureOf(FLOW), textureOf(PRESSURE)];
  const [carried, pushed] = [textureOf(FLOW), textureOf(FLOW)];

  return {
    sampler,
    texture: () => textureOf(FLOW),
    tank: (pushers, besideThem = []) => {
      const flow = textureOf(FLOW);
      const pressures = [textureOf(PRESSURE), textureOf(PRESSURE)] as const;
      const phase = (stage: string, { from, to, other = unused, pressureIn = pressures[0], pressureOut = unusedPressure }: Through): FluidPhase => ({
        pipeline: pipelines.get(stage)!,
        group: device.createBindGroup({
          label,
          layout,
          entries: [
            { binding: at.pushers, resource: { buffer: pushers } },
            { binding: at.flowIn, resource: from },
            { binding: at.flowOut, resource: to },
            { binding: at.pressureIn, resource: pressureIn },
            { binding: at.pressureOut, resource: pressureOut },
            { binding: at.sampler, resource: sampler },
            { binding: at.otherIn, resource: other },
            ...besideThem,
          ],
        }),
      });
      const settling = Array.from({ length: pressurePasses }, (_, pass) => phase('settle', { from: flow, to: carried, other: spare, pressureIn: pressures[pass % 2 === 0 ? 0 : 1], pressureOut: pressures[pass % 2 === 0 ? 1 : 0] }));
      return {
        flow,
        flowing: [phase('advect', { from: flow, to: carried }), phase('spin', { from: carried, to: spare }), phase('push', { from: carried, to: pushed, other: spare }), phase('squeeze', { from: pushed, to: spare }), ...settling, phase('relieve', { from: pushed, to: flow, pressureIn: pressures[pressurePasses % 2 === 0 ? 0 : 1] })],
        moving: (stage, from, to) => phase(stage, { from: flow, to, other: from }),
      };
    },
    run: (encoder, phases) => {
      const pass = encoder.beginComputePass({ label });
      for (const { pipeline, group } of phases) {
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(width / WORKGROUP, height / WORKGROUP, depthOrArrayLayers / WORKGROUP);
      }
      pass.end();
    },
  };
}
