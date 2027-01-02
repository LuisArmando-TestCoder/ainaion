/** @central Draws the paths and lights of a lesson over a composited view, hidden by whatever stands before them. While no lesson draws anything it records no pass at all. */
import type { MeshBall } from '../mesh/measured.ts';
import type { Picture } from '../world/in-view.ts';
import { ballRound, ballsOfRows, seenRuns } from './seen-runs.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { Vec3 } from '../math/vec3.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { TRACE_FLOATS, TRACE_VERTICES, traceWgsl } from './shaders/trace.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export { TRACE_FLOATS };
export const MOST_TRACES = 1600;

export interface Trace {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly wide: number;
  readonly strength: number;
  readonly paint: Vec3;
}

export interface TracesShown {
  readonly rows: Float32Array;
  readonly count: number;
}

export interface TracePass {
  readonly upload: (shown: TracesShown | undefined) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Picture, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

const OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export function packTrace({ from, to, wide, strength, paint }: Trace, out: Float32Array, index: number): void {
  out.set([...from, wide, ...to, strength, ...paint, 0], index * TRACE_FLOATS);
}

export function createTracePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): TracePass {
  const label = 'traces';
  const buffer = device.createBuffer({ label, size: MOST_TRACES * TRACE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
  const module = shaderOf(device, { label, code: traceWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'traceVertex' },
    fragment: { module, entryPoint: 'traceFragment', targets: [{ format: SCENE_FORMAT, blend: OVER }] },
    primitive: { topology: 'triangle-strip', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  let balls: readonly MeshBall[] = [];
  return {
    upload: (shown) => {
      const count = Math.min(shown?.count ?? 0, MOST_TRACES);
      balls = shown ? ballsOfRows(shown.rows, TRACE_FLOATS, count, (at) => ballRound([at(0), at(1), at(2)], [at(4), at(5), at(6)], at(3) * Math.SQRT2)) : [];
      if (shown && count > 0) device.queue.writeBuffer(buffer, 0, shown.rows as Float32Array<ArrayBuffer>, 0, count * TRACE_FLOATS);
    },
    draw: (encoder, view, scene, output, region) => {
      const runs = seenRuns(view, balls);
      if (runs.length === 0) return;
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setPipeline(pipeline.now);
      runs.forEach(({ first, count }) => pass.draw(TRACE_VERTICES, count, 0, first));
      pass.end();
    },
  };
}
