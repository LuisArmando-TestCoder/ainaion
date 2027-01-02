/** @central Draws the water that runs off the giants' feet. Nothing is simulated: the short past of every shedding foot is uploaded each frame and the shader hangs its strips from it. */
import type { MeshBall } from '../mesh/measured.ts';
import type { Picture } from '../world/in-view.ts';
import { ballsOfRows, seenRuns } from './seen-runs.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { SHED_FLOATS, SHED_WATER, SHEDDING_FLOATS } from '../life/giant/shed-water.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { SHED_STRIPS, SHED_VERTICES, shedBall, shedWaterWgsl } from './shaders/shed-water.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface GiantWaterPass {
  readonly upload: (shedding: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Picture) => number;
}

export function createGiantWaterPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): GiantWaterPass {
  const label = 'giant water';
  const moments = device.createBuffer({ label, size: SHEDDING_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: moments } }] });
  const module = shaderOf(device, { label, code: shedWaterWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'shedVertex' },
    fragment: { module, entryPoint: 'shedFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  let balls: readonly MeshBall[] = [];
  return {
    upload: (shedding) => {
      const feet = shedding[0]!;
      balls = ballsOfRows(shedding.subarray(SHED_FLOATS.header), SHED_WATER.moments * SHED_FLOATS.moment, feet, shedBall);
      if (feet > 0) device.queue.writeBuffer(moments, 0, shedding as Float32Array<ArrayBuffer>);
    },
    draw: (pass, view) => {
      const runs = seenRuns(view, balls);
      if (runs.length === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      return runs.reduce((triangles, { first, count }) => {
        pass.draw(SHED_VERTICES, SHED_STRIPS * count, 0, SHED_STRIPS * first);
        return triangles + (SHED_STRIPS * count * SHED_VERTICES) / 3;
      }, 0);
    },
  };
}
