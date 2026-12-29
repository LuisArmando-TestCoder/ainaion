/** @central Draws everyone who is human: whoever became one, and the other people in the world. Each wears a body of the one FigureShape, and all who wear the same are drawn at once. Natives stay out of a land where nobody lives, but visitors are drawn wherever they walk. */
import { BODY_NAMES, type BodyName } from '../body/bodies.ts';
import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FIGURE_VERTEX_BUFFERS, type FigureShape } from './figure-shape.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { HUMAN_COPIES, humanWgsl } from './shaders/human.wgsl.ts';
import type { HumanCopy } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export interface HumanPass {
  readonly upload: (natives: readonly HumanCopy[], visitors: readonly HumanCopy[]) => void;
  readonly drawNatives: (pass: GPURenderPassEncoder) => void;
  readonly drawVisitors: (pass: GPURenderPassEncoder) => void;
}

const COPY_FLOATS = 8;
const ORIGINS = ['natives', 'visitors'] as const;
type Origin = (typeof ORIGINS)[number];

interface Run {
  readonly body: BodyName;
  readonly first: number;
  readonly count: number;
}

export function createHumanPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shape: FigureShape): HumanPass {
  const label = 'human';
  const boneBytes = shape.boneCount * DUAL_QUATERNION_FLOATS * 4;
  const bones = device.createBuffer({ label, size: boneBytes * HUMAN_COPIES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const copyData = new Float32Array(COPY_FLOATS * HUMAN_COPIES);
  const copies = device.createBuffer({ label, size: copyData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    ],
  });
  const module = shaderOf(device, { label, code: humanWgsl(plan, shape.boneCount) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'humanVertex', buffers: [...FIGURE_VERTEX_BUFFERS] },
    fragment: { module, entryPoint: 'humanFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: bones } }, { binding: 1, resource: { buffer: copies } }] });
  let runs: Readonly<Record<Origin, readonly Run[]>> = { natives: [], visitors: [] };
  const draw = (origin: Origin) => (pass: GPURenderPassEncoder): void => {
    if (runs[origin].length === 0) return;
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(1, group);
    runs[origin].forEach(({ body, first, count }) => shape.drawCopies(pass, body, count, first));
  };
  return {
    upload: (natives, visitors) => {
      const drawn = [...natives.map((copy) => ({ ...copy, origin: 'natives' as const })), ...visitors.map((copy) => ({ ...copy, origin: 'visitors' as const }))].slice(0, HUMAN_COPIES);
      const ordered = ORIGINS.flatMap((origin) => BODY_NAMES.flatMap((body) => drawn.filter((each) => each.origin === origin && each.body === body)));
      const runsOf = (origin: Origin): readonly Run[] => BODY_NAMES.flatMap((body) => {
        const isOne = (each: (typeof ordered)[number]): boolean => each.origin === origin && each.body === body;
        const count = ordered.filter(isOne).length;
        return count > 0 ? [{ body, first: ordered.findIndex(isOne), count }] : [];
      });
      runs = { natives: runsOf('natives'), visitors: runsOf('visitors') };
      if (ordered.length === 0) return;
      ordered.forEach(({ bones: turns, clip, coated }, copy) => {
        device.queue.writeBuffer(bones, copy * boneBytes, turns as Float32Array<ArrayBuffer>);
        copyData.set([...clip, coated, 0, 0, 0], copy * COPY_FLOATS);
      });
      device.queue.writeBuffer(copies, 0, copyData);
    },
    drawNatives: draw('natives'),
    drawVisitors: draw('visitors'),
  };
}
