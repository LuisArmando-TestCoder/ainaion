/** @central Lays the sea mist of a planet's misty coast over a picture whose air has already been drawn, for planets whose air is not the common fog. It covers the screen once, after the air and before the being, and does nothing on a planet without such a coast. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { renderPipeline } from './late-pipeline.ts';
import { confine, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { hasMist, woodMistPassWgsl } from './shaders/wood-mist.wgsl.ts';
import type { ScreenRegion } from '../world/portal.ts';
import type { WorldResources } from './world-resources.ts';

export interface WoodMistPass {
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined) => void;
}

const CLEAR_AIR: WoodMistPass = { draw: () => undefined };

export function createWoodMistPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): WoodMistPass {
  if (!hasMist(plan)) return CLEAR_AIR;
  const label = 'wood mist';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const module = device.createShaderModule({ label, code: woodMistPassWgsl(plan) });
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
    draw: (encoder, scene, output, region) => {
      const pass = encoder.beginRenderPass({ label, colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, screenOf(scene));
      pass.setPipeline(pipeline.now);
      pass.draw(3);
      pass.end();
    },
  };
}
