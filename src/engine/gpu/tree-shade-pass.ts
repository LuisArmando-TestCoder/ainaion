/** @central Keeps the shade of trees and rocks up to date. It draws those near the being as the sun sees them, into the two pictures described by TREE_SHADE, and only when the sun has turned, the being has walked or new trees were planted or have grown. */
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { onWholeTexels, sunAxes, turnKeepingShadows } from '../world/sun-lens.ts';
import type { Band, Plot } from '../world/forest.ts';
import { createTreeLists } from './forest-lists.ts';
import { TREE_VERTEX_BUFFER, type ForestShelf } from './forest-shelf.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { DEPTH_FORMAT } from './scene-targets.ts';
import { INSTANCE_FLOATS } from './shaders/forest.wgsl.ts';
import { TREE_CAST_WGSL } from './shaders/tree-cast.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './shaders/tree-shade.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import { renderPipeline } from './late-pipeline.ts';

export interface TreeShadePass {
  readonly renew: (encoder: GPUCommandEncoder, plots: readonly Plot[], around: Vec3, sun: Vec3) => void;
}

interface Drawn {
  readonly around: Vec3;
  readonly sun: Vec3;
  readonly plots: number;
}

const { reaches, castsMiddleWithin, sunTurnsDegrees, stoneSteps, beingMoves, plotsWait, sunAtLeast, pixels } = TREE_SHADE;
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
  const module = device.createShaderModule({ label: 'tree cast', code: TREE_CAST_WGSL });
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
  let drawn: Drawn | undefined;
  let waited = 0;

  const standing = (plots: readonly Plot[], around: Vec3): number => plots.length + (rocks.grown?.(around) ?? 0);

  const hasTurned = (from: Vec3, around: Vec3, sun: Vec3): boolean => {
    const allowed = rocks.hasBuilt?.(around) ? turnKeepingShadows(dot(normalize(around), sun), stoneSteps, sunTurnsDegrees) : sunTurnsDegrees;
    return dot(from, sun) < Math.cos((allowed * Math.PI) / 180);
  };

  const isStale = (plots: readonly Plot[], around: Vec3, sun: Vec3): boolean => {
    waited += 1;
    if (!drawn || hasTurned(drawn.sun, around, sun) || distanceBetween(drawn.around, around) > beingMoves) return true;
    return waited % plotsWait === 0 && drawn.plots !== standing(plots, around);
  };

  return {
    renew: (encoder, plots, around, sun) => {
      if (!isStale(plots, around, sun)) return;
      waited = 0;
      drawn = { around, sun, plots: standing(plots, around) };
      if (dot(normalize(around), sun) < sunAtLeast) {
        device.queue.writeBuffer(map.lens, 0, new Float32Array(TREE_SHADE_LENS.floats));
        return;
      }
      rocks.gather(around, sun);
      const runs = lists.sort(plots, { eye: scale(around, 1 + TREE_SHADE.looksFrom / length(around)), planes: [], bandOf: castShare });
      device.queue.writeBuffer(map.lens, 0, lensAt(around, sun));
      const trees = instances.atLeast(lists.count() * INSTANCE_FLOATS * 4);
      device.queue.writeBuffer(trees, 0, lists.data(), 0, lists.count() * INSTANCE_FLOATS);
      const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: map.lens } }, { binding: 1, resource: { buffer: trees } }] });
      layers.forEach(({ pipeline, view, casts }, layer) => {
        const pass = encoder.beginRenderPass({ label: 'tree shade', colorAttachments: [], depthStencilAttachment: { view, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(0, group);
        shelf.draw(pass, runs.filter(({ band }) => casts(band)));
        rocks.draw(pass, layer);
        pass.end();
      });
    },
  };
}
