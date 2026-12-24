/** @central Lights the scene with one set's lamps and fires, then adds the glow of the air around them to the composited view, one instanced draw for each kind that burns. It reads the solids where the scatter shader left them, so a lamp and its light can never part. */
import type { ScreenRegion } from '../world/portal.ts';
import { SOLID_FLOATS, SOLIDS_EACH, type SolidSet } from '../world/solid-set.ts';
import { confine, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { ADDED_LIGHT, INSTANCE_COUNT_AT, SOLID_ARGS, type ScatteredPass } from './scattered-pass.ts';
import { LAMP_LIGHT_VERTICES, lampLightWgsl } from './shaders/lamp-light.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface LampLightPass {
  readonly lightSurfaces: (encoder: GPUCommandEncoder, scene: SceneTargets, region?: ScreenRegion) => void;
  readonly lightAir: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

interface SeenGroups {
  readonly surfaces: GPUBindGroup;
  readonly air: GPUBindGroup;
}

const BARE_ARGS = 4;
const BRIGHTENS: GPUBlendState = { color: { srcFactor: 'dst', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export function createLampLightPass(device: GPUDevice, world: WorldResources, seed: number, set: SolidSet, scattered: ScatteredPass): LampLightPass {
  const burning = Object.values(set).flatMap(({ light }, index) => (light ? [index] : []));
  const stretch = SOLIDS_EACH * SOLID_FLOATS * 4;
  const args = device.createBuffer({ label: 'lamp light args', size: burning.length * BARE_ARGS * 4, usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(args, 0, new Uint32Array(burning.flatMap(() => [LAMP_LIGHT_VERTICES, 0, 0, 0])));
  const solidLayout = device.createBindGroupLayout({ label: 'lamp solids', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const depthLayout = device.createBindGroupLayout({ label: 'lit surfaces', entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const sceneLayout = device.createBindGroupLayout({
    label: 'lit air',
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
    ],
  });
  const groups = burning.map((index) => device.createBindGroup({ layout: solidLayout, entries: [{ binding: 0, resource: { buffer: scattered.instances, offset: index * stretch, size: stretch } }] }));
  const module = device.createShaderModule({ label: 'lamp light', code: lampLightWgsl(seed, set) });
  const pipelineOf = (entryPoint: string, seen: GPUBindGroupLayout, blend: GPUBlendState): GPURenderPipeline =>
    device.createRenderPipeline({
      label: `lamp light ${entryPoint}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, solidLayout, seen] }),
      vertex: { module, entryPoint: 'lampLightVertex' },
      fragment: { module, entryPoint, targets: [{ format: SCENE_FORMAT, blend }] },
      primitive: { topology: 'triangle-strip', cullMode: 'none' },
    });
  const surfaces = pipelineOf('surfaceFragment', depthLayout, BRIGHTENS);
  const air = pipelineOf('airFragment', sceneLayout, ADDED_LIGHT);
  const scenes = new WeakMap<SceneTargets, SeenGroups>();
  const groupsFor = (scene: SceneTargets): SeenGroups => {
    const depth = { binding: 0, resource: scene.depth.createView() };
    const kept = scenes.get(scene) ?? {
      surfaces: device.createBindGroup({ layout: depthLayout, entries: [depth] }),
      air: device.createBindGroup({ layout: sceneLayout, entries: [depth, { binding: 1, resource: scene.color.createView() }] }),
    };
    scenes.set(scene, kept);
    return kept;
  };
  const drawLights = (encoder: GPUCommandEncoder, target: GPUTexture, region: ScreenRegion | undefined, pipeline: GPURenderPipeline, seen: GPUBindGroup): void => {
    const pass = encoder.beginRenderPass({ label: 'lamp light', colorAttachments: [{ view: target.createView(), loadOp: 'load', storeOp: 'store' }] });
    confine(pass, region, target);
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(2, seen);
    groups.forEach((group, slot) => {
      pass.setBindGroup(1, group);
      pass.drawIndirect(args, slot * BARE_ARGS * 4);
    });
    pass.end();
  };
  return {
    lightSurfaces: (encoder, scene, region) => {
      burning.forEach((index, slot) => encoder.copyBufferToBuffer(scattered.drawArgs, index * SOLID_ARGS * 4 + INSTANCE_COUNT_AT, args, slot * BARE_ARGS * 4 + INSTANCE_COUNT_AT, 4));
      drawLights(encoder, scene.color, region, surfaces, groupsFor(scene).surfaces);
    },
    lightAir: (encoder, scene, output, region) => drawLights(encoder, output, region, air, groupsFor(scene).air),
  };
}
