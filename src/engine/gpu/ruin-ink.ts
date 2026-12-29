/** @central Draws what is written on the walls of the ruins, right after their stone and in the same frame. Writing that is farther than RUIN_INK_SEEN or outside the picture costs nothing. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { WritingRun } from '../mesh/cave/writing-mesh.ts';
import { joinedWriting, layFlat } from '../mesh/script/flat-ink.ts';
import type { Writing } from '../world/writing/bare-walls.ts';
import { seenBy } from '../world/in-view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { INK_BLEND, INK_CORNER, type SignsShown, signsLayout } from './clue-ink.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { ruinInkWgsl } from './shaders/ruin-ink.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const RUIN_INK_SEEN = 60;

export interface RuinWriting {
  readonly vertices: GPUBuffer;
  readonly runs: readonly WritingRun[];
}

export interface WrittenRuin {
  readonly group: GPUBindGroup;
  readonly writing: RuinWriting;
  readonly worldOf: (local: Vec3) => Vec3;
}

export interface RuinInk {
  readonly ink: (signs: SignsShown) => void;
  readonly write: (writings: readonly Writing[]) => RuinWriting | undefined;
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'camera'>, ruins: readonly WrittenRuin[]) => number;
}

export function createRuinInk(device: GPUDevice, world: WorldResources, plan: PlanetPlan, ruinLayout: GPUBindGroupLayout): RuinInk {
  const label = 'ruin writing';
  const signs = signsLayout(device);
  const module = shaderOf(device, { label, code: ruinInkWgsl(plan) });
  const paint = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, ruinLayout, signs.layout] }),
    vertex: { module, entryPoint: 'inkVertex', buffers: [INK_CORNER] },
    fragment: { module, entryPoint: 'inkFragment', targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater', depthBias: 4, depthBiasSlopeScale: 1 },
  });
  let shown: GPUBindGroup | undefined;

  return {
    ink: (picture) => {
      shown = signs.groupOf(picture);
    },
    write: (written) => {
      if (written.length === 0) return undefined;
      const { vertices, runs } = joinedWriting(written.map(({ signs: own }) => layFlat(own)));
      const buffer = device.createBuffer({ label, size: vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(buffer, 0, vertices);
      return { vertices: buffer, runs };
    },
    draw: (pass, view, ruins) => {
      if (!shown || ruins.length === 0) return 0;
      const sees = seenBy(view);
      const isLegible = (centre: Vec3, radius: number): boolean => distanceBetween(centre, view.camera) < RUIN_INK_SEEN && sees(centre, radius);
      const legible = ruins.map(({ worldOf, writing: { vertices, runs }, group }) => ({ vertices, group, runs: runs.filter(({ centre, radius }) => isLegible(worldOf(centre), radius)) })).filter(({ runs }) => runs.length > 0);
      if (legible.length === 0) return 0;
      pass.setPipeline(paint.now);
      pass.setBindGroup(2, shown);
      for (const { vertices, group, runs } of legible) {
        pass.setBindGroup(1, group);
        pass.setVertexBuffer(0, vertices);
        for (const { first, count } of runs) pass.draw(count, 1, first);
      }
      return legible.reduce((sum, { runs }) => sum + runs.reduce((own, { count }) => own + count / 3, 0), 0);
    },
  };
}
