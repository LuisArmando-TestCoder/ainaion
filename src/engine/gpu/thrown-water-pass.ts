/** @central Draws the water that thrusts have in the air, for every vessel on every water. Nothing is simulated: the last few places each jet struck are uploaded and the shader works out from their age where the water has flown. Nobody on the water, nothing drawn. */
import { inPicture } from '../world/in-view.ts';
import { THROWN_FLOATS, THROWN_WATER } from '../world/thrown-water.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { THROWN_VERTICES, thrownWaterWgsl } from './shaders/thrown-water.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export interface ThrownWaterPass {
  readonly upload: (thrown: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'mirror'>) => number;
}

const { header, floatsEach, reach } = THROWN_WATER;

function seenRange(thrown: Float32Array, view: Pick<FrameView, 'viewProjection' | 'mirror'>): readonly [first: number, count: number] {
  const sees = inPicture(view);
  const seen = Array.from({ length: thrown[0]! }, (_, place) => place).filter((place) => {
    const [x, y, z] = thrown.subarray(header + place * floatsEach);
    return sees([x!, y!, z!], reach);
  });
  return [seen[0] ?? 0, seen.length > 0 ? seen.at(-1)! - seen[0]! + 1 : 0];
}

export function createThrownWaterPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): ThrownWaterPass {
  const label = 'thrown water';
  const strikes = device.createBuffer({ label, size: THROWN_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: strikes } }] });
  const module = shaderOf(device, { label, code: thrownWaterWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'thrownVertex' },
    fragment: { module, entryPoint: 'thrownFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  let now = new Float32Array(1);
  return {
    upload: (thrown) => {
      now = thrown as Float32Array<ArrayBuffer>;
      if (thrown[0]! > 0) device.queue.writeBuffer(strikes, 0, thrown as Float32Array<ArrayBuffer>);
    },
    draw: (pass, view) => {
      if (now[0] === 0) return 0;
      const [first, count] = seenRange(now, view);
      if (count === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.draw(THROWN_VERTICES, count, 0, first);
      return (THROWN_VERTICES * count) / 3;
    },
  };
}
