/** @central Draws the woods of a planet whose recipe has `biomes`: the shelf holds the body of every kind once, the pass sorts what each view sees, and the shade caster draws the same plants into the shade pictures beside trees and rocks. The woods near the eye are sown a little at a time in `tend`, so no picture waits for a forest. */
import { SOLID_FLOATS } from '../mesh/woodland/parts.ts';
import { meanPaintOf, type WoodModels, woodModelsPatiently } from '../mesh/woodland/models.ts';
import { keptForFew } from '../math/last-few.ts';
import type { Patient } from '../math/patience.ts';
import { distanceBetween, normalize, type Vec3 } from '../math/vec3.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { type PlanetWoods, type Storey, type WoodPlot, WOODS } from '../world/woodland/index.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { createFarWoodsPainter, farPaintsOf, type FarPaints } from './far-woods-painter.ts';
import { gritSampler } from './grit-bake.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import { computePipeline, renderPipeline, shaderOf } from './late-pipeline.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { type Slack, STEADY_LOOK, steadyLook, type SteadyLook, stillHolds } from '../world/steady-look.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { LEAF_POINTS } from './shaders/leaf-outline.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import { CROWN_FLOATS, WOOD_CAST_WGSL, WOOD_INSTANCE_FLOATS, WOOD_STATE_FLOATS, WOOD_STATE_GROUP, woodDrawWgsl, woodStateWgsl } from './shaders/wood-plants.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { FrameView } from './view.ts';
import { createWoodLists, layPlots, type LeafShape, type WoodRun } from './wood-lists.ts';
import type { WorldResources } from './world-resources.ts';

export const WOOD_CAST = { low: 24, details: [0.5, 0.15] } as const;

const SHAPES = ['close', 'near', 'far'] as const satisfies readonly LeafShape[];

type LeafPipelines = Readonly<Record<LeafShape, GPURenderPipeline>>;
type LatePipelines = Readonly<Record<LeafShape, ReturnType<typeof renderPipeline>>>;

const leafPipelines = (made: (points: Record<string, number>) => LatePipelines[LeafShape]): LatePipelines => ({ close: made({ LEAF_POINTS: LEAF_POINTS.close }), near: made({ LEAF_POINTS: LEAF_POINTS.near }), far: made({ LEAF_POINTS: LEAF_POINTS.far }) });
const readyNow = ({ close, near, far }: LatePipelines): LeafPipelines => ({ close: close.now, near: near.now, far: far.now });
const FLOAT = 4;

export interface WoodShelf {
  readonly fill: () => Patient<void>;
  readonly held: () => { readonly models: WoodModels['models']; readonly leaves: GPUBuffer; readonly corners: GPUBuffer; readonly triangles: GPUBuffer; readonly farPaints: FarPaints } | undefined;
}

export interface WoodPass {
  readonly sort: (view: Pick<FrameView, 'camera' | 'viewProjection' | 'detail' | 'mirror'>) => void;
  readonly hasToStir: (sways: boolean) => boolean;
  readonly stir: (pass: GPUComputePassEncoder) => void;
  readonly draw: (pass: GPURenderPassEncoder) => number;
}

type WoodEye = WoodPass;

type HeldWoods = NonNullable<ReturnType<WoodShelf['held']>>;

const isSameRow = <Each>(one: readonly Each[], other: readonly Each[]): boolean => one.length === other.length && one.every((each, index) => each === other[index]);

export const NO_WOODS: WoodPass = { sort: () => undefined, hasToStir: () => false, stir: () => undefined, draw: () => 0 };

const CORNER_BUFFER: GPUVertexBufferLayout = { arrayStride: SOLID_FLOATS * FLOAT, attributes: [...[0, 1, 2].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })), { shaderLocation: 3, offset: 48, format: 'float32' }] };

export function createWoodShelf(device: GPUDevice): WoodShelf {
  let held: ReturnType<WoodShelf['held']>;
  const laid = (label: string, data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  return {
    held: () => held,
    fill: function* () {
      const { models, leaves, corners, triangles } = yield* woodModelsPatiently();
      const farPaints = farPaintsOf((kind) => meanPaintOf({ models, leaves }, kind));
      held = { models, leaves: laid('wood leaves', leaves, GPUBufferUsage.STORAGE), corners: laid('wood corners', corners, GPUBufferUsage.VERTEX), triangles: laid('wood triangles', triangles, GPUBufferUsage.INDEX), farPaints };
    },
  };
}

const REPLOTTED_AFTER = 5;

export function createPlotsAround(woods: PlanetWoods, storey: Storey): (eye: Vec3, metres: number) => readonly WoodPlot[] {
  const plotsFor = keptForFew(
    (before: { readonly eye: Vec3; readonly metres: number }, now) => before.metres === now.metres && distanceBetween(before.eye, now.eye) <= REPLOTTED_AFTER,
    ({ eye, metres }) => woods.plotsNear(normalize(eye), metres + REPLOTTED_AFTER),
  );
  return (eye, metres) => {
    if (!woods.isAround(eye)) return [];
    return plotsFor({ eye, metres }).flatMap((plot) => woods.grownAt(plot, storey) ?? []);
  };
}

const drawRuns = (pass: GPURenderPassEncoder, runs: readonly WoodRun[], shelf: HeldWoods, pipelines: { readonly leaf: LeafPipelines; readonly solid: GPURenderPipeline }): number => {
  const leafy = SHAPES.reduce((sofar, shape) => {
    const points = LEAF_POINTS[shape];
    pass.setPipeline(pipelines.leaf[shape]);
    return runs.filter(({ leaves, leafShape }) => leaves > 0 && leafShape === shape).reduce((triangles, { model, first, count, leaves }) => {
      pass.draw(leaves * points, count, model.firstLeaf * points, first);
      return triangles + (leaves * points * count) / 3;
    }, sofar);
  }, 0);
  pass.setPipeline(pipelines.solid);
  pass.setVertexBuffer(0, shelf.corners);
  pass.setIndexBuffer(shelf.triangles, 'uint32');
  return runs.reduce((triangles, { model, first, count, solid: { first: firstIndex, indices } }) => {
    if (indices > 0) pass.drawIndexed(indices, count, firstIndex, model.firstCorner, first);
    return triangles + (indices / 3) * count;
  }, leafy);
};

const storage = (binding: number, visibility: number): GPUBindGroupLayoutEntry => ({ binding, visibility, buffer: { type: 'read-only-storage' } });

export function createWoodPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shelf: WoodShelf, woods: PlanetWoods, { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>): WoodPass {
  const { VERTEX, FRAGMENT, COMPUTE } = GPUShaderStage;
  const label = 'woods';
  const stirring = device.createBindGroupLayout({ label, entries: [storage(0, COMPUTE), { binding: 1, visibility: COMPUTE, buffer: { type: 'storage' } }, { binding: 2, visibility: COMPUTE, buffer: { type: 'uniform' } }] });
  const drawing = device.createBindGroupLayout({ label, entries: [...[0, 1, 2, 3].map((binding) => storage(binding, VERTEX)), { binding: 4, visibility: FRAGMENT, texture: { viewDimension: '3d' } }, { binding: 5, visibility: FRAGMENT, sampler: {} }, { binding: 6, visibility: FRAGMENT, texture: { viewDimension: '3d' } }] });
  const gritty = [grit.createView(), gritSampler(device), lumps.createView()];
  const stir = computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, stirring] }), compute: { module: shaderOf(device, { label: 'wood state', code: woodStateWgsl(plan) }), entryPoint: 'stateOfPlants' } });
  const module = shaderOf(device, { label, code: woodDrawWgsl(plan) });
  const painted = (vertex: string, fragment: string, buffers: GPUVertexBufferLayout[], constants?: Record<string, number>) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, drawing] }),
    vertex: { module, entryPoint: vertex, buffers, ...(constants ? { constants } : {}) },
    fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const leaf = leafPipelines((points) => painted('leafVertex', 'leafLight', [], points));
  const solid = painted('solidVertex', 'solidLight', [CORNER_BUFFER]);
  const laidOut = layPlots(woods.lyingOf);
  const farWoods = createFarWoodsPainter(device, world, plan, woods);
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  const forEye = (slack: Slack, isMirrored: boolean): WoodEye => {
    const lists = createWoodLists(woods.lyingOf, laidOut);
    const [standing, low] = [createPlotsAround(woods, 'standing'), createPlotsAround(woods, 'low')];
    const [plants, crowns, states] = [createGrowingBuffer(device, 'wood plants', usage), createGrowingBuffer(device, 'wood crowns', usage), createGrowingBuffer(device, 'wood states', GPUBufferUsage.STORAGE)];
    const counted = device.createBuffer({ label: 'wood count', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const far = farWoods.forEye();
    let chosenFrom: { readonly look: SteadyLook; readonly plots: readonly WoodPlot[]; readonly detail: number } | undefined;
    let runs: readonly WoodRun[] = [];
    let isUnlit = false;
    let groups: { readonly stirred: GPUBindGroup; readonly drawn: GPUBindGroup } | undefined;
    const send = (held: HeldWoods): void => {
      const rows = plants.atLeast(lists.count() * WOOD_INSTANCE_FLOATS * FLOAT);
      const rims = crowns.atLeast(lists.crowns().byteLength);
      const winds = states.atLeast(lists.count() * WOOD_STATE_FLOATS * FLOAT);
      device.queue.writeBuffer(rows, 0, lists.plants(), 0, lists.count() * WOOD_INSTANCE_FLOATS);
      device.queue.writeBuffer(rims, 0, lists.crowns());
      device.queue.writeBuffer(counted, 0, new Uint32Array([lists.count(), 0, 0, 0]));
      const bound = (layout: GPUBindGroupLayout, buffers: readonly GPUBuffer[], others: readonly GPUBindingResource[] = []): GPUBindGroup => device.createBindGroup({ label, layout, entries: [...buffers.map((buffer) => ({ buffer })), ...others].map((resource, binding) => ({ binding, resource })) });
      groups = { stirred: bound(stirring, [rows, winds, counted]), drawn: bound(drawing, [rows, winds, rims, held.leaves], gritty) };
    };
    return {
      sort: (view) => {
        const held = shelf.held();
        if (!held) return;
        const { camera, detail } = view;
        const [trees, brush] = [standing(camera, WOODS.reach.standing), low(camera, WOODS.reach.low)];
        const plots = [...trees, ...brush];
        if (chosenFrom?.detail === detail && stillHolds(chosenFrom.look, view) && isSameRow(chosenFrom.plots, plots) && lists.stillLies()) return;
        const look = steadyLook(view, slack);
        const { planes } = look;
        chosenFrom = { look, plots, detail };
        runs = lists.sort(trees, brush, { eye: camera, planes, detail, isMirrored }, held.models);
        far.sort(camera, planes, held.farPaints);
        if (runs.length === 0) return;
        send(held);
        isUnlit = true;
      },
      hasToStir: (sways) => runs.length > 0 && groups !== undefined && (sways || isUnlit),
      stir: (pass) => {
        if (runs.length === 0 || !groups) return;
        isUnlit = false;
        pass.setPipeline(stir.now);
        pass.setBindGroup(0, world.group);
        pass.setBindGroup(1, groups.stirred);
        pass.dispatchWorkgroups(Math.ceil(lists.count() / WOOD_STATE_GROUP));
      },
      draw: (pass) => {
        const held = shelf.held();
        if (!held) return 0;
        const groves = far.draw(pass);
        if (runs.length === 0 || !groups) return groves;
        pass.setBindGroup(0, world.group);
        pass.setBindGroup(1, groups.drawn);
        return groves + drawRuns(pass, runs, held, { leaf: readyNow(leaf), solid: solid.now });
      },
    };
  };
  const [own, mirrored] = [forEye(STEADY_LOOK.ownEye, false), forEye(STEADY_LOOK.mirror, true)];
  let eye = own;
  return {
    sort: (view) => {
      eye = view.mirror?.isMirrored ? mirrored : own;
      eye.sort(view);
    },
    hasToStir: (sways) => eye.hasToStir(sways),
    stir: (pass) => eye.stir(pass),
    draw: (pass) => eye.draw(pass),
  };
}

export function createWoodShade(device: GPUDevice, map: TreeShadeMap, shelf: WoodShelf, woods: PlanetWoods): ShadeCaster {
  const label = 'wood cast';
  const { reaches } = TREE_SHADE;
  const { VERTEX } = GPUShaderStage;
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: VERTEX, buffer: { type: 'uniform' } }, ...[1, 2, 3].map((binding) => storage(binding, VERTEX))] });
  const module = shaderOf(device, { label, code: WOOD_CAST_WGSL });
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  const layers = reaches.map((reach, layer) => {
    const cast = (entryPoint: string, buffers: GPUVertexBufferLayout[], constants?: Record<string, number>) => renderPipeline(device, {
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint, constants: { REACH: reach, ...constants }, buffers },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    });
    const leaf = leafPipelines((points) => cast('leafVertex', [], points));
    const solid = cast('solidVertex', [CORNER_BUFFER]);
    const lists = createWoodLists(woods.lyingOf);
    const [standing, low] = [createPlotsAround(woods, 'standing'), createPlotsAround(woods, 'low')];
    const [plants, crowns] = [createGrowingBuffer(device, 'casting plants', usage), createGrowingBuffer(device, 'casting crowns', usage)];
    let runs: readonly WoodRun[] = [];
    let group: GPUBindGroup | undefined;
    return {
      gather: (around: Vec3): void => {
        const held = shelf.held();
        const casts = reach * Math.SQRT2 + TREE_SHADE.castsFrom;
        runs = held ? lists.sort(standing(around, casts), layer === 0 ? low(around, WOOD_CAST.low) : [], { eye: around, planes: [], detail: WOOD_CAST.details[layer]!, isCasting: true, onlyTrees: layer > 0 }, held.models) : [];
        if (!held || runs.length === 0) return;
        const rows = plants.atLeast(lists.count() * WOOD_INSTANCE_FLOATS * FLOAT);
        const rims = crowns.atLeast(Math.max(CROWN_FLOATS * FLOAT, lists.crowns().byteLength));
        device.queue.writeBuffer(rows, 0, lists.plants(), 0, lists.count() * WOOD_INSTANCE_FLOATS);
        device.queue.writeBuffer(rims, 0, lists.crowns());
        group = device.createBindGroup({ label, layout, entries: [map.casting, rows, rims, held.leaves].map((buffer, binding) => ({ binding, resource: { buffer } })) });
      },
      draw: (pass: GPURenderPassEncoder): void => {
        const held = shelf.held();
        if (runs.length === 0 || !group || !held) return;
        pass.setBindGroup(0, group);
        drawRuns(pass, runs, held, { leaf: readyNow(leaf), solid: solid.now });
      },
    };
  });
  const [standing, low] = [createPlotsAround(woods, 'standing'), createPlotsAround(woods, 'low')];
  return {
    grown: (around, layer) => standing(around, reaches[layer]!).length + (layer === 0 ? low(around, WOOD_CAST.low).length : 0) + (shelf.held() ? 1 : 0),
    gather: (around, wanted) => wanted.forEach((layer) => layers[layer]!.gather(around)),
    draw: (pass, layer) => layers[layer]!.draw(pass),
  };
}
