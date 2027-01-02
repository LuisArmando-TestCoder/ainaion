/** @central Draws the stairs and rope bridges in the ground pass, and into the shade pictures beside the rocks. A stair or bridge that is behind the eye, over the horizon or far off costs nothing, and its small parts are left out from some way away. Only the few pieces within reach of a hand are laid with their worn shape: `timberRuns` tells for each piece how it is drawn and joins neighbours that are drawn alike into one call, and since a worn shape has sunk back into its box by then, no change is seen. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { LAID_ROPE, lobedUntil, WORN_STICK, wornUntil } from '../mappings/geometry/index.ts';
import { distanceBetween, length, type Vec3 } from '../math/vec3.ts';
import { seenBy } from '../world/in-view.ts';
import { type LooseBoard, type Piece, TIMBER, type TimberSite, type Timberwork } from '../world/timberwork.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { BOX_POINTS, TIMBER_CAST_WGSL, TIMBER_POINTS, type TimberStage, timberWgsl } from './shaders/timber.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { TimberShelf } from './timber-shelf.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const TIMBER_SEEN = { within: 420, boardsWithin: 130, boardsFall: 34, roundUntil: 7 } as const;

const WORN_UNTIL = wornUntil(WORN_STICK);
const NEAR = Math.max(WORN_UNTIL, TIMBER_SEEN.roundUntil);
const STAGES = Object.keys(TIMBER_POINTS) as readonly TimberStage[];

export interface TimberRun {
  readonly stage: TimberStage;
  readonly first: number;
  readonly count: number;
}

function stageOf({ half, matter }: Piece, at: Vec3, eye: Vec3): TimberStage {
  const metres = distanceBetween(at, eye) - length(half);
  if (matter === 'coil') return metres < TIMBER_SEEN.roundUntil ? 'round' : 'box';
  if (matter !== 'rope') return metres < WORN_UNTIL ? 'worn' : 'box';
  if (metres < lobedUntil(LAID_ROPE, half[0])) return 'lobed';
  return metres < TIMBER_SEEN.roundUntil ? 'round' : 'box';
}

function runsAmong(first: number, end: number, stageAt: (row: number) => TimberStage): readonly TimberRun[] {
  const runs: { stage: TimberStage; first: number; count: number }[] = [];
  for (let row = first; row < end; row++) {
    const stage = stageAt(row);
    const last = runs.at(-1);
    if (last?.stage === stage) last.count += 1;
    else runs.push({ stage, first: row, count: 1 });
  }
  return runs;
}

export function timberRuns(pieces: readonly Piece[], site: TimberSite, metres: number, eye: Vec3): readonly TimberRun[] {
  if (metres > TIMBER.farFrom && site.endFar > site.end) return [{ stage: 'box', first: site.end, count: site.endFar - site.end }];
  const end = metres < TIMBER.fineWithin ? site.end : site.firstFine;
  if (metres > NEAR) return [{ stage: 'box', first: site.first, count: end - site.first }];
  return runsAmong(site.first, end, (row) => stageOf(pieces[row]!, pieces[row]!.at, eye));
}

export function boardRuns(loose: readonly LooseBoard[], { firstBoard, endBoard }: TimberSite, placeOf: TimberShelf['boardAt'], eye: Vec3): readonly TimberRun[] {
  return runsAmong(firstBoard, endBoard, (row) => stageOf(loose[row]!.piece, placeOf(row), eye));
}

export interface TimberPass {
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

export function createTimberPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shelf: TimberShelf, { pieces, sites, loose }: Pick<Timberwork, 'pieces' | 'sites' | 'loose'>): TimberPass {
  const module = shaderOf(device, { label: 'timber', code: timberWgsl(plan) });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [world.layout, shelf.layout] });
  const drawnBy = (entryPoint: string): Late<GPURenderPipeline> => renderPipeline(device, {
    label: 'timber',
    layout,
    vertex: { module, entryPoint },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const pipelines: Readonly<Record<TimberStage, Late<GPURenderPipeline>>> = { worn: drawnBy('wornVertex'), lobed: drawnBy('lobedVertex'), round: drawnBy('roundVertex'), box: drawnBy('boxVertex') };
  return {
    draw: (pass, view) => {
      const near = sites.map((site) => ({ site, metres: distanceBetween(site.middle, view.camera) - site.reach })).filter(({ metres }) => metres < TIMBER_SEEN.within);
      if (near.length === 0) return 0;
      const sees = seenBy(view);
      const shown = near.filter(({ site }) => sees(site.middle, site.reach));
      const strewn = near.filter(({ site, metres }) => metres < TIMBER_SEEN.boardsWithin && site.endBoard > site.firstBoard && sees(site.middle, site.reach + TIMBER_SEEN.boardsFall));
      if (shown.length + strewn.length === 0) return 0;
      let corners = 0;
      const lay = (runs: readonly TimberRun[]): void => STAGES.forEach((stage) => {
        const alike = runs.filter((run) => run.stage === stage);
        if (alike.length === 0) return;
        pass.setPipeline(pipelines[stage].now);
        alike.forEach(({ first, count }) => pass.draw(TIMBER_POINTS[stage], count, 0, first));
        corners += alike.reduce((sum, { count }) => sum + count, 0) * TIMBER_POINTS[stage];
      });
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, shelf.pieces);
      lay(shown.flatMap(({ site, metres }) => timberRuns(pieces, site, metres, view.camera)));
      if (strewn.length > 0) pass.setBindGroup(1, shelf.boards);
      lay(strewn.flatMap(({ site }) => boardRuns(loose, site, shelf.boardAt, view.camera)));
      return corners / 3;
    },
  };
}

export function createTimberShade(device: GPUDevice, map: TreeShadeMap, shelf: TimberShelf, sites: readonly TimberSite[]): ShadeCaster {
  const label = 'timber cast';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const module = shaderOf(device, { label, code: TIMBER_CAST_WGSL });
  const pipelines = TREE_SHADE.reaches.map((reach) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, shelf.layout] }),
    vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach } },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  }));
  const lens = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: map.casting } }] });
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
  grown: (around, layer) => casters.reduce((sum, { grown }) => sum + (grown?.(around, layer) ?? 0), 0),
  gather: (around, layers) => casters.forEach((caster) => caster.gather(around, layers)),
  draw: (pass, layer, sun) => casters.forEach((caster) => caster.draw(pass, layer, sun)),
});
