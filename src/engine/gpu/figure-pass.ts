import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FIGURE_VERTEX_BUFFERS, type FigureShape } from './figure-shape.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { figureWgsl } from './shaders/figure.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface FigurePass {
  readonly upload: (bones: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

export function createFigurePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shape: FigureShape): FigurePass {
  const module = shaderOf(device, { label: 'figure', code: figureWgsl(plan, shape.boneCount) });
  const pipeline = renderPipeline(device, {
    label: 'figure',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, shape.boneLayout] }),
    vertex: { module, entryPoint: 'vertexMain', buffers: [...FIGURE_VERTEX_BUFFERS] },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    upload: shape.pose,
    draw: (pass) => {
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, shape.boneGroup);
      pass.setPipeline(pipeline.now);
      shape.draw(pass);
    },
  };
}
