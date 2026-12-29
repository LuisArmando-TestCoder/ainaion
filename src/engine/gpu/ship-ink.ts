/** @central The clues on the plates of the great ship. They ride in the ship's own metres and are drawn right after its inside, on the same picture. The words for a traveller show only once the ship has left the ground. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { layFlat } from '../mesh/script/flat-ink.ts';
import { WRITING_VERTEX_FLOATS } from '../mesh/cave/writing-mesh.ts';
import { writeInShip } from '../world/clues/clue-walls.ts';
import { INK_BLEND, INK_CORNER, type SignsShown, signsLayout } from './clue-ink.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { shipInkWgsl } from './shaders/ship-ink.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export type { SignsShown } from './clue-ink.ts';
export const SHIP_SAMPLES = [1, 4] as const;

export interface ShipInk {
  readonly ink: (signs: SignsShown) => void;
  readonly draw: (pass: GPURenderPassEncoder, samples: (typeof SHIP_SAMPLES)[number]) => number;
}

export function createShipInk(device: GPUDevice, world: WorldResources, plan: PlanetPlan, aboard: GPUBuffer): ShipInk {
  const label = 'ship interior writing';
  const signs = signsLayout(device);
  const shipLayout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }] });
  const ship = device.createBindGroup({ label, layout: shipLayout, entries: [{ binding: 0, resource: { buffer: aboard } }] });
  const module = shaderOf(device, { label, code: shipInkWgsl(plan) });
  const [through, around] = SHIP_SAMPLES.map((count) => renderPipeline(device, {
    label: `${label}, ${count}`,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, shipLayout, signs.layout] }),
    vertex: { module, entryPoint: 'inkVertex', buffers: [INK_CORNER] },
    fragment: { module, entryPoint: 'inkFragment', targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
    multisample: { count },
  }));
  const texts = [false, true].map((isInFlight) => layFlat(writeInShip(isInFlight)).vertices);
  const corners = texts.map(({ length }) => length / WRITING_VERTEX_FLOATS) as [number, number];
  const vertices = device.createBuffer({ label, size: texts.reduce((sum, { byteLength }) => sum + byteLength, 0), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  texts.forEach((text, index) => device.queue.writeBuffer(vertices, index === 0 ? 0 : texts[0]!.byteLength, text));
  let written: GPUBindGroup | undefined;

  return {
    ink: (shown) => {
      written = signs.groupOf(shown);
    },
    draw: (pass, samples) => {
      if (!written) return 0;
      pass.setPipeline((samples === 1 ? through : around)!.now);
      pass.setBindGroup(1, ship);
      pass.setBindGroup(2, written);
      pass.setVertexBuffer(0, vertices);
      pass.draw(corners[0], 1, 0, 0);
      pass.draw(corners[1], 1, corners[0], 1);
      return (corners[0] + corners[1]) / 3;
    },
  };
}
