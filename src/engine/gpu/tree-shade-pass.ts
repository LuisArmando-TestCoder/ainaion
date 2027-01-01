/** @central Keeps the shade of trees and rocks up to date. It draws those near the being as the sun sees them, into the two pictures described by TREE_SHADE, and only when the sun has turned so far that a shadow would be seen to move, the being has walked or new trees were planted or have grown. */
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { onWholeTexels, sunAxes } from '../world/sun-lens.ts';
import type { Band, Plot } from '../world/forest.ts';
import { createTreeLists, type TreeRun } from './forest-lists.ts';
import { TREE_VERTEX_BUFFER, type ForestShelf } from './forest-shelf.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { DEPTH_FORMAT } from './scene-targets.ts';
import { INSTANCE_FLOATS } from './shaders/forest.wgsl.ts';
import { TREE_CAST_WGSL } from './shaders/tree-cast.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './shaders/tree-shade.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import { createGathering, createShadeRenewal } from './shade-renewal.ts';
import { unseenTurn } from './shade-steps.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface ShadeSeen {
  readonly around: Vec3;
  readonly sun: Vec3;
  readonly lens: Vec3;
  readonly pixelAngle: number;
}

export interface TreeShadePass {
  readonly renew: (encoder: GPUCommandEncoder, plots: readonly Plot[], seen: ShadeSeen) => void;
}

const { reaches, castsMiddleWithin, sunAtLeast, pixels } = TREE_SHADE;
const CLOSE_CASTS = reaches[0] * Math.SQRT2 + TREE_SHADE.castsFrom;
const WIDE_CASTS = reaches[1] * Math.SQRT2 + TREE_SHADE.castsFrom;

function castShare(metres: number, band: Band): number {
  if (band === 'middle') return metres < castsMiddleWithin ? 1 : 0;
  if (band === 'far') return metres >= castsMiddleWithin && metres < CLOSE_CASTS ? 1 : 0;
  return band === 'speck' && metres < WIDE_CASTS ? 1 : 0;
}

function lensAt(around: Vec3, sun: Vec3): Float32Array<ArrayBuffer> {
  const axes = sunAxes(sun);
  const lens = new Float32Array(TREE_SHADE_LENS.floats);
  lens.set([...onWholeTexels(around, axes, (2 * reaches[1]) / pixels), 1, ...axes.right, 0, ...axes.over, 0, ...sun, 0]);
  return lens;
}

export function createTreeShadePass(device: GPUDevice, map: TreeShadeMap, shelf: ForestShelf, rocks: ShadeCaster): TreeShadePass {
  const layout = device.createBindGroupLayout({
    label: 'tree cast',
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const module = shaderOf(device, { label: 'tree cast', code: TREE_CAST_WGSL });
  const layers = reaches.map((reach, layer) => ({
    pipeline: renderPipeline(device, {
      label: 'tree cast',
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach }, buffers: [TREE_VERTEX_BUFFER] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    }),
    view: map.texture.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1 }),
    casts: (band: Band): boolean => (band === 'speck') === (layer === 1),
  }));
  const lists = createTreeLists();
  const instances = createGrowingBuffer(device, 'casting trees', GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
  const renewal = createShadeRenewal();
  const gatherings = reaches.map(createGathering);
  let runs: readonly TreeRun[] = [];
  let group: GPUBindGroup | undefined;
  const gather = (plots: readonly Plot[], around: Vec3, wanted: readonly number[]): void => {
    rocks.gather(around, wanted);
    runs = lists.sort(plots, { eye: scale(around, 1 + TREE_SHADE.looksFrom / length(around)), planes: [], bandOf: (metres, band) => ({ share: castShare(metres, band), stands: 1 }) });
    const trees = instances.atLeast(lists.count() * INSTANCE_FLOATS * 4);
    device.queue.writeBuffer(trees, 0, lists.data(), 0, lists.count() * INSTANCE_FLOATS);
    group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: map.casting } }, { binding: 1, resource: { buffer: trees } }] });
  };
  const standing = (plots: readonly Plot[]) => (around: Vec3, layer: number): number => plots.length + (rocks.grown?.(around, layer) ?? 0);

  return {
    renew: (encoder, plots, { around, sun, lens: eye, pixelAngle }) => {
      const high = dot(normalize(around), sun);
      const lensAway = distanceBetween(eye, around);
      const stands = standing(plots);
      const due = renewal.due({ around, sun, standing: stands, turnAllowed: (layer) => unseenTurn(layer, high, lensAway, pixelAngle) });
      if (due.length === 0) return;
      const isLit = high >= sunAtLeast;
      const lens = isLit ? lensAt(around, sun) : new Float32Array(TREE_SHADE_LENS.floats);
      due.forEach((layer) => device.queue.writeBuffer(map.lens, layer * lens.byteLength, lens));
      if (!isLit) return;
      device.queue.writeBuffer(map.casting, 0, lens);
      const stale = due.filter((layer) => gatherings[layer]!.isDue(around, stands(around, layer)));
      if (stale.length > 0) gather(plots, around, stale);
      due.forEach((layer) => {
        const { pipeline, view, casts } = layers[layer]!;
        const pass = encoder.beginRenderPass({ label: 'tree shade', colorAttachments: [], depthStencilAttachment: { view, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(0, group!);
        shelf.draw(pass, runs.filter(({ band }) => casts(band)));
        rocks.draw(pass, layer, sun);
        pass.end();
      });
    },
  };
}
