/** @central Draws the debris of the tree's storm into a view that already holds its solid things. Pieces hide behind the world but leave no depth of their own. */
import { inPicture } from '../world/in-view.ts';
import type { FrameView } from './view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { DEBRIS_VERTICES, STORM_DEBRIS } from '../world/storm-debris.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { stormDebrisWgsl } from './shaders/storm-debris.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface StormDebrisPass {
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'mirror' | 'camera' | 'detail'>) => void;
}

const COVERS: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };

export function createStormDebrisPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, heart: Vec3): StormDebrisPass {
  const module = shaderOf(device, { label: 'storm debris', code: stormDebrisWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label: 'storm debris',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout] }),
    vertex: { module, entryPoint: 'debrisVertex' },
    fragment: { module, entryPoint: 'debrisFragment', targets: [{ format: SCENE_FORMAT, blend: { color: COVERS, alpha: COVERS } }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  return {
    draw: (pass, view) => {
      if (distanceBetween(view.camera, heart) > STORM_DEBRIS.visibleFrom || !inPicture(view)(heart, STORM_DEBRIS.endsAt + STORM_DEBRIS.highest)) return;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.draw(DEBRIS_VERTICES, Math.ceil(STORM_DEBRIS.pieces * view.detail));
    },
  };
}
