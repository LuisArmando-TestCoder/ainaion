/** @central The one way to build and run a full-screen pass: a covering triangle, a bind group of what it reads and the textures it fills. */
import type { ScreenRegion } from '../world/portal.ts';
import { confine } from './scene-targets.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface Part {
  readonly target: GPUTexture;
  readonly region: ScreenRegion;
}

export interface FullscreenPass {
  readonly bind: (...resources: readonly GPUBindingResource[]) => GPUBindGroup;
  readonly run: (encoder: GPUCommandEncoder, group: GPUBindGroup, target: GPUTextureView, load?: GPULoadOp, part?: Part) => void;
}

export type FullscreenReads = readonly ('uniform' | 'depth' | 'color' | 'volume' | 'sampler')[];

function entryOf(kind: FullscreenReads[number], binding: number): GPUBindGroupLayoutEntry {
  const visibility = GPUShaderStage.FRAGMENT;
  if (kind === 'uniform') return { binding, visibility, buffer: { type: 'uniform' } };
  if (kind === 'sampler') return { binding, visibility, sampler: { type: 'filtering' } };
  if (kind === 'volume') return { binding, visibility, texture: { sampleType: 'float', viewDimension: '3d' } };
  return { binding, visibility, texture: { sampleType: kind === 'depth' ? 'depth' : 'float' } };
}

export function createFullscreenPass(device: GPUDevice, label: string, code: string, format: GPUTextureFormat, reads: FullscreenReads, blend?: GPUBlendState): FullscreenPass {
  const layout = device.createBindGroupLayout({ label, entries: reads.map(entryOf) });
  const module = shaderOf(device, { label, code });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format, ...(blend && { blend }) }] },
    primitive: { topology: 'triangle-list' },
  });
  return {
    bind: (...resources) => device.createBindGroup({ label, layout, entries: resources.map((resource, binding) => ({ binding, resource })) }),
    run: (encoder, group, target, load = 'clear', part) => {
      const pass = encoder.beginRenderPass({ label, colorAttachments: [{ view: target, loadOp: load, storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, group);
      if (part) confine(pass, part.region, part.target);
      pass.draw(3);
      pass.end();
    },
  };
}
