/** @central Draws the being: its lit body among the other solids, and over the finished solids the black shape of whatever part of it they hide. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FIGURE_VERTEX_BUFFERS, type FigureShape } from './figure-shape.ts';
import type { HallAir } from './hall-air.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { figureWgsl, hiddenFigureWgsl } from './shaders/figure.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface FigurePass {
  readonly upload: (bones: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
  readonly drawHidden: (pass: GPURenderPassEncoder, scene: SceneTargets) => void;
}

const HIDDEN = 'hidden figure';

export function createFigurePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shape: FigureShape, air: HallAir): FigurePass {
  const module = shaderOf(device, { label: 'figure', code: figureWgsl(plan, shape.boneCount) });
  const pipeline = renderPipeline(device, {
    label: 'figure',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, shape.boneLayout, air.layout] }),
    vertex: { module, entryPoint: 'vertexMain', buffers: [...FIGURE_VERTEX_BUFFERS] },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const depthLayout = device.createBindGroupLayout({ label: HIDDEN, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const hiddenModule = shaderOf(device, { label: HIDDEN, code: hiddenFigureWgsl(plan, shape.boneCount) });
  const hidden = renderPipeline(device, {
    label: HIDDEN,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, shape.boneLayout, depthLayout] }),
    vertex: { module: hiddenModule, entryPoint: 'vertexMain', buffers: [...FIGURE_VERTEX_BUFFERS] },
    fragment: { module: hiddenModule, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'less' },
  });
  const drawWith = (pass: GPURenderPassEncoder, drawn: typeof pipeline, seen: GPUBindGroup): void => {
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(1, shape.boneGroup);
    pass.setBindGroup(2, seen);
    pass.setPipeline(drawn.now);
    shape.draw(pass);
  };
  return {
    upload: shape.pose,
    draw: (pass) => drawWith(pass, pipeline, air.group),
    drawHidden: (pass, { depth }) => drawWith(pass, hidden, device.createBindGroup({ label: HIDDEN, layout: depthLayout, entries: [{ binding: 0, resource: depth.createView() }] })),
  };
}
