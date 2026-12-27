/** @central Draws the stones with clues in the ground pass, and their writing right on them. A stone behind the eye, over the horizon or farther than CLUES_SEEN costs nothing, and its text is drawn only from where it can be made out. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { add, distanceBetween, scale } from '../math/vec3.ts';
import { clueStoneMesh, STONE_VERTEX_FLOATS, writeOnStone } from '../mesh/clue-stone-mesh.ts';
import { WRITING_VERTEX_FLOATS } from '../mesh/cave/writing-mesh.ts';
import { layFlat } from '../mesh/script/flat-ink.ts';
import { BY_NIGHT, type ClueStone, stoneSize } from '../world/clues/clue-stones.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { ClueName } from '../world/script/clue-messages.ts';
import { INK_BLEND, INK_CORNER, type SignsShown, signsLayout } from './clue-ink.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { clueStoneWgsl } from './shaders/clue-stone.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const CLUES_SEEN = { stone: 130, ink: 45, most: 32, rowFloats: 16 } as const;

export interface CluePass {
  readonly ink: (signs: SignsShown) => void;
  readonly upload: (stones: readonly ClueStone[]) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'camera'>) => number;
}

interface Carved {
  readonly stone: GPUBuffer;
  readonly corners: number;
  readonly ink: GPUBuffer;
  readonly inkCorners: number;
}

export function createCluePass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): CluePass {
  const label = 'clues';
  const signs = signsLayout(device);
  const rowsLayout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const rows = device.createBuffer({ label, size: CLUES_SEEN.most * CLUES_SEEN.rowFloats * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const placed = device.createBindGroup({ label, layout: rowsLayout, entries: [{ binding: 0, resource: { buffer: rows } }] });
  const module = device.createShaderModule({ label, code: clueStoneWgsl(plan) });
  const body = renderPipeline(device, {
    label: 'clue stones',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, rowsLayout] }),
    vertex: { module, entryPoint: 'stoneVertex', buffers: [{ arrayStride: STONE_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }] }] },
    fragment: { module, entryPoint: 'stoneFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const paint = renderPipeline(device, {
    label: 'clue writing',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, rowsLayout, signs.layout] }),
    vertex: { module, entryPoint: 'inkVertex', buffers: [INK_CORNER] },
    fragment: { module, entryPoint: 'inkFragment', targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater', depthBias: 4, depthBiasSlopeScale: 1 },
  });
  const laid = (values: Float32Array<ArrayBuffer>): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: values.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, values);
    return buffer;
  };
  const carved = new Map<ClueName, Carved>();
  const carvedOf = (clue: ClueName): Carved => {
    const known = carved.get(clue);
    if (known) return known;
    const [stone, ink] = [clueStoneMesh(clue), layFlat(writeOnStone(clue)).vertices];
    const made = { stone: laid(stone), corners: stone.length / STONE_VERTEX_FLOATS, ink: laid(ink), inkCorners: ink.length / WRITING_VERTEX_FLOATS };
    carved.set(clue, made);
    return made;
  };
  let written: GPUBindGroup | undefined;
  let stones: readonly ClueStone[] = [];

  return {
    ink: (shown) => {
      written = signs.groupOf(shown);
    },
    upload: (next) => {
      if (next === stones) return;
      stones = next;
      device.queue.writeBuffer(rows, 0, new Float32Array(stones.flatMap(({ clue, root, up, across, out }) => [...root, BY_NIGHT.has(clue) ? 1 : 0, ...across, 0, ...up, 0, ...out, 0])));
    },
    draw: (pass, { viewProjection, camera }) => {
      const planes = sidePlanes(viewProjection);
      const shown = stones
        .map(({ clue, root, up }, index) => {
          const { half, tall } = stoneSize(clue);
          const [middle, reach] = [add(root, scale(up, tall / 2)), Math.hypot(half, tall / 2) + 0.3];
          return { index, clue, metres: distanceBetween(middle, camera), isShown: distanceBetween(middle, camera) < CLUES_SEEN.stone && sphereTouches(planes, middle, reach) && isOverHorizon(camera, middle, reach) };
        })
        .filter(({ isShown }) => isShown);
      if (shown.length === 0) return 0;
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, placed);
      pass.setPipeline(body.now);
      let corners = 0;
      const lay = (buffer: GPUBuffer, count: number, index: number): void => {
        pass.setVertexBuffer(0, buffer);
        pass.draw(count, 1, 0, index);
        corners += count;
      };
      shown.forEach(({ clue, index }) => lay(carvedOf(clue).stone, carvedOf(clue).corners, index));
      const legible = written ? shown.filter(({ metres }) => metres < CLUES_SEEN.ink) : [];
      if (written && legible.length > 0) {
        pass.setPipeline(paint.now);
        pass.setBindGroup(2, written);
        legible.forEach(({ clue, index }) => lay(carvedOf(clue).ink, carvedOf(clue).inkCorners, index));
      }
      return corners / 3;
    },
  };
}
