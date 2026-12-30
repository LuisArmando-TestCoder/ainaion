/** @central Draws the red butterflies of the meadow paths. Their stretches of path are uploaded once; where each one is, the shader works out from the time, and how its wings beat it reads from the sheet of the animals that are only for show. They lie in runs along the paths, and a run that nobody sees is not drawn. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { BUTTERFLIES, BUTTERFLY_FLOATS } from '../world/butterflies.ts';
import { seenBy } from '../world/in-view.ts';
import { animalMotions } from './motions.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { BUTTERFLY_VERTICES, butterflyWgsl } from './shaders/butterfly.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

type Lens = Pick<FrameView, 'camera' | 'viewProjection'>;

export interface ButterflyPass {
  readonly draw: (pass: GPURenderPassEncoder, view: Lens) => void;
}

export const BUTTERFLY_RUNS = { most: 48, longest: 40, strays: 5 } as const;

export interface ButterflyRun {
  readonly first: number;
  readonly count: number;
  readonly middle: Vec3;
  readonly reach: number;
}

export function butterflyRuns(stretches: Float32Array): readonly ButterflyRun[] {
  const middleOf = (index: number): Vec3 => [...stretches.subarray(index * BUTTERFLY_FLOATS + 8, index * BUTTERFLY_FLOATS + 11)] as unknown as Vec3;
  const farthestKnot = (index: number, from: Vec3): number => Math.max(...Array.from({ length: BUTTERFLIES.knots }, (_, knot) => distanceBetween(from, [...stretches.subarray(index * BUTTERFLY_FLOATS + knot * 4, index * BUTTERFLY_FLOATS + knot * 4 + 3)] as unknown as Vec3)));
  const runs: ButterflyRun[] = [];
  let run: ButterflyRun | undefined;
  for (let index = 0; index < stretches.length / BUTTERFLY_FLOATS; index++) {
    const isJoined = run && run.count < BUTTERFLY_RUNS.most && distanceBetween(run.middle, middleOf(index)) < BUTTERFLY_RUNS.longest;
    if (run && !isJoined) runs.push(run);
    const { first, count, middle, reach } = isJoined ? run! : { first: index, count: 0, middle: middleOf(index), reach: 0 };
    run = { first, count: count + 1, middle, reach: Math.max(reach, farthestKnot(index, middle) + BUTTERFLY_RUNS.strays) };
  }
  return run ? [...runs, run] : runs;
}

export function runsInView(runs: readonly ButterflyRun[], view: Lens): readonly ButterflyRun[] {
  const near = runs.filter(({ middle, reach }) => distanceBetween(middle, view.camera) - reach < BUTTERFLIES.fadeEnd);
  if (near.length === 0) return near;
  const sees = seenBy(view);
  return near.filter(({ middle, reach }) => sees(middle, reach));
}

export function createButterflyPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, stretches: Float32Array<ArrayBuffer>): ButterflyPass {
  const label = 'butterflies';
  if (stretches.length === 0) return { draw: () => undefined };
  const runs = butterflyRuns(stretches);
  const buffer = device.createBuffer({ label, size: stretches.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, stretches);
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
  const motions = animalMotions(device, 'shown');
  const module = shaderOf(device, { label, code: butterflyWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout, motions.layout] }),
    vertex: { module, entryPoint: 'butterflyVertex' },
    fragment: { module, entryPoint: 'butterflyFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    draw: (pass, view) => {
      const seen = runsInView(runs, view);
      if (seen.length === 0) return;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, motions.group);
      seen.forEach(({ first, count }) => pass.draw(BUTTERFLY_VERTICES, count, 0, first));
    },
  };
}
