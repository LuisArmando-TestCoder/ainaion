/** @central Lays one more kind of air, such as the mist of a coast, over a picture in the very pass that draws its own air, so it costs no pass of its own. The shader that it is given covers the screen once with `mistFragment` and reads the depth of the picture; without a shader the air stays clear. */
import { renderPipeline } from './late-pipeline.ts';
import { SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import type { WorldResources } from './world-resources.ts';

export interface AirLayer {
  readonly draw: (pass: GPURenderPassEncoder, scene: SceneTargets) => void;
}

const CLEAR_AIR: AirLayer = { draw: () => undefined };

export function createAirLayer(device: GPUDevice, world: WorldResources, label: string, code: string | undefined): AirLayer {
  if (code === undefined) return CLEAR_AIR;
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const module = device.createShaderModule({ label, code });
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'mistFragment', targets: [{ format: SCENE_FORMAT, blend: { color: over, alpha: over }, writeMask: GPUColorWrite.RED | GPUColorWrite.GREEN | GPUColorWrite.BLUE }] },
    primitive: { topology: 'triangle-list' },
  });
  const screens = new WeakMap<SceneTargets, GPUBindGroup>();
  const screenOf = (scene: SceneTargets): GPUBindGroup => {
    const group = screens.get(scene) ?? device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: scene.depth.createView() }] });
    screens.set(scene, group);
    return group;
  };
  return {
    draw: (pass, scene) => {
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, screenOf(scene));
      pass.setPipeline(pipeline.now);
      pass.draw(3);
    },
  };
}
