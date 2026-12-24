/** @central Adds the light of one set's lamps and fires to a composited view, one instanced draw for each kind that burns. It reads the solids where the scatter shader left them, so a lamp and its light can never part. */
import type { ScreenRegion } from '../world/portal.ts';
import { SOLID_FLOATS, SOLIDS_EACH, type SolidSet } from '../world/solid-set.ts';
import { confine, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { ADDED_LIGHT, INSTANCE_COUNT_AT, SOLID_ARGS, type ScatteredPass } from './scattered-pass.ts';
import { LAMP_LIGHT_VERTICES, lampLightWgsl } from './shaders/lamp-light.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface LampLightPass {
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

const BARE_ARGS = 4;

export function createLampLightPass(device: GPUDevice, world: WorldResources, seed: number, set: SolidSet, scattered: ScatteredPass): LampLightPass {
  const burning = Object.values(set).flatMap(({ light }, index) => (light ? [index] : []));
  const stretch = SOLIDS_EACH * SOLID_FLOATS * 4;
  const args = device.createBuffer({ label: 'lamp light args', size: burning.length * BARE_ARGS * 4, usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(args, 0, new Uint32Array(burning.flatMap(() => [LAMP_LIGHT_VERTICES, 0, 0, 0])));
  const solidLayout = device.createBindGroupLayout({ label: 'lamp solids', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const sceneLayout = device.createBindGroupLayout({
    label: 'lit scene',
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
    ],
  });
  const groups = burning.map((index) => device.createBindGroup({ layout: solidLayout, entries: [{ binding: 0, resource: { buffer: scattered.instances, offset: index * stretch, size: stretch } }] }));
  const module = device.createShaderModule({ label: 'lamp light', code: lampLightWgsl(seed, set) });
  const pipeline = device.createRenderPipeline({
    label: 'lamp light',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, solidLayout, sceneLayout] }),
    vertex: { module, entryPoint: 'lampLightVertex' },
    fragment: { module, entryPoint: 'lampLightFragment', targets: [{ format: SCENE_FORMAT, blend: ADDED_LIGHT }] },
    primitive: { topology: 'triangle-strip', cullMode: 'none' },
  });
  const scenes = new WeakMap<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = scenes.get(scene) ?? device.createBindGroup({ layout: sceneLayout, entries: [{ binding: 0, resource: scene.depth.createView() }, { binding: 1, resource: scene.color.createView() }] });
    scenes.set(scene, kept);
    return kept;
  };
  return {
    draw: (encoder, scene, output, region) => {
      burning.forEach((index, slot) => encoder.copyBufferToBuffer(scattered.drawArgs, index * SOLID_ARGS * 4 + INSTANCE_COUNT_AT, args, slot * BARE_ARGS * 4 + INSTANCE_COUNT_AT, 4));
      const pass = encoder.beginRenderPass({ label: 'lamp light', colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(2, groupFor(scene));
      groups.forEach((group, slot) => {
        pass.setBindGroup(1, group);
        pass.drawIndirect(args, slot * BARE_ARGS * 4);
      });
      pass.end();
    },
  };
}
