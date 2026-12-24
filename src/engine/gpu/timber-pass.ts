/** @central Draws the stairs and rope bridges in the ground pass, and into the shade pictures beside the rocks. A stair or bridge that is behind the eye, over the horizon or far off costs nothing, and its small parts are left out from some way away. */
import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import { TIMBER, type TimberSite } from '../world/timberwork.ts';
import { renderPipeline } from './late-pipeline.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { BOX_POINTS, TIMBER_CAST_WGSL, timberWgsl } from './shaders/timber.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { TimberShelf } from './timber-shelf.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const TIMBER_SEEN = { within: 420, boardsWithin: 130, boardsFall: 34 } as const;

export interface TimberPass {
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

export function createTimberPass(device: GPUDevice, world: WorldResources, seed: number, shelf: TimberShelf, sites: readonly TimberSite[]): TimberPass {
  const module = device.createShaderModule({ label: 'timber', code: timberWgsl(seed) });
  const pipeline = renderPipeline(device, {
    label: 'timber',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, shelf.layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    draw: (pass, view) => {
      const near = sites.map((site) => ({ site, metres: distanceBetween(site.middle, view.camera) - site.reach })).filter(({ metres }) => metres < TIMBER_SEEN.within);
      if (near.length === 0) return 0;
      const planes = sidePlanes(view.viewProjection);
      const standing = near.filter(({ site }) => distanceBetween(site.middle, view.walker) < view.opening.woodMetres);
      const shown = standing.filter(({ site }) => sphereTouches(planes, site.middle, site.reach) && isOverHorizon(view.camera, site.middle, site.reach));
      const strewn = standing.filter(({ site, metres }) => metres < TIMBER_SEEN.boardsWithin && site.endBoard > site.firstBoard && sphereTouches(planes, site.middle, site.reach + TIMBER_SEEN.boardsFall));
      if (shown.length + strewn.length === 0) return 0;
      let drawn = 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, shelf.pieces);
      for (const { site, metres } of shown) {
        const isFar = metres > TIMBER.farFrom && site.endFar > site.end;
        const first = isFar ? site.end : site.first;
        const count = (isFar ? site.endFar : metres < TIMBER.fineWithin ? site.end : site.firstFine) - first;
        pass.draw(BOX_POINTS, count, 0, first);
        drawn += count;
      }
      if (strewn.length > 0) pass.setBindGroup(1, shelf.boards);
      for (const { site: { firstBoard, endBoard } } of strewn) {
        pass.draw(BOX_POINTS, endBoard - firstBoard, 0, firstBoard);
        drawn += endBoard - firstBoard;
      }
      return (drawn * BOX_POINTS) / 3;
    },
  };
}

export function createTimberShade(device: GPUDevice, map: TreeShadeMap, shelf: TimberShelf, sites: readonly TimberSite[]): ShadeCaster {
  const label = 'timber cast';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const module = device.createShaderModule({ label, code: TIMBER_CAST_WGSL });
  const pipelines = TREE_SHADE.reaches.map((reach) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, shelf.layout] }),
    vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach } },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  }));
  const lens = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: map.lens } }] });
  let around: Vec3 = [0, 0, 0];
  return {
    gather: (place) => {
      around = place;
    },
    draw: (pass, layer) => {
      const reach = TREE_SHADE.reaches[layer]! * Math.SQRT2 + TREE_SHADE.castsFrom;
      const near = sites.filter((site) => distanceBetween(site.middle, around) - site.reach < reach);
      if (near.length === 0) return;
      pass.setPipeline(pipelines[layer]!.now);
      pass.setBindGroup(0, lens);
      pass.setBindGroup(1, shelf.pieces);
      near.forEach(({ first, firstFine, end }) => pass.draw(BOX_POINTS, (layer === 0 ? end : firstFine) - first, 0, first));
      if (layer > 0) return;
      pass.setBindGroup(1, shelf.boards);
      near.forEach(({ firstBoard, endBoard }) => pass.draw(BOX_POINTS, endBoard - firstBoard, 0, firstBoard));
    },
  };
}

export const castingTogether = (casters: readonly ShadeCaster[]): ShadeCaster => ({
  gather: (around) => casters.forEach((caster) => caster.gather(around)),
  draw: (pass, layer) => casters.forEach((caster) => caster.draw(pass, layer)),
});
