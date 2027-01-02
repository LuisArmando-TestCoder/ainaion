/** @central Draws what stands on the mountains: the fences of the coloured ranges, and the shade that the temple casts. Each work is one still mesh, drawn whole or not at all by its distance, the view and the horizon; the same works cast into the shade pictures beside the trees and rocks. A work may have `copies`, which are drawn in one call, and works of one mesh that lie in a row are drawn in one call too. A work that begins `beyond` some distance leaves the ground before it to a finer one. A work says in `place` what its land tells it (world/land-place.ts). A mesh that is only ever seen as shade is shelved by `shelveCasts`, which keeps nothing but its places, each once. What never changes is shelved by `shelveStillWorks`, which keeps each corner once. `createWorksCover` lays works into the depth first by a much plainer shader, a hair behind where they stand so no card rounds a hole into them, and then a brush that `isCovered` paints only what is really seen, each pixel once: worth it where things stand behind things and their paint is dear. WORKS_SEEN holds how far off each is drawn. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { type Place, PLACELESS } from '../mappings/places/index.ts';
import { slicedAlong, type Standing, standingBall, uprightBall } from '../mesh/measured.ts';
import { trailWorks } from '../mesh/mountain-works.ts';
import { placesOf } from '../mesh/packed-work.ts';
import { shareCorners } from '../mesh/cave/shared-corners.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { seenBy } from '../world/in-view.ts';
import type { SierraTrail } from '../world/sierra-trails.ts';
import type { Temple } from '../world/temple.ts';
import { PLANET } from '../world/terrain-params.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { ROCK_INSTANCE_FLOATS } from './rock-lists.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { timesFartherIn } from './salt-mirror.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { mountainWorksWgsl } from './shaders/mountain-works.wgsl.ts';
import { PLACED_CAST_WGSL } from './shaders/rock-cast.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const WORKS_SEEN = { trail: { within: 130 }, castsWithin: 90, slice: 48, coverBehind: 16 } as const;

export interface TempleMasses extends Pick<Temple, 'foot' | 'ahead' | 'shrine'> {
  readonly shell: Float32Array<ArrayBuffer>;
  readonly courts: Float32Array<ArrayBuffer>;
  readonly statue: Float32Array<ArrayBuffer>;
}

export interface MountainWorksPass {
  readonly draw: (pass: GPURenderPassEncoder, view: Looking) => number;
}

export interface Copy {
  readonly foot: Vec3;
  readonly own: number;
}

export interface StandingWork {
  readonly mesh: Float32Array<ArrayBuffer>;
  readonly foot: Vec3;
  readonly ahead: Vec3;
  readonly own: number;
  readonly middle: Vec3;
  readonly within: number;
  readonly reach: number;
  readonly beyond?: number;
  readonly copies?: readonly Copy[];
  readonly place?: Place;
}

export type CastingWork = Omit<StandingWork, 'within' | 'beyond' | 'copies' | 'place'>;

interface Cast {
  readonly middle: Vec3;
  readonly reach: number;
  readonly first: number;
  readonly count: number;
  readonly row: number;
  readonly many: number;
}

interface Work extends Cast {
  readonly within: number;
  readonly beyond: number;
}

export interface CastShelf {
  readonly works: readonly Cast[];
  readonly vertices: GPUBuffer;
  readonly indices?: GPUBuffer;
  readonly layout: GPUVertexBufferLayout;
  readonly placed: GPUBuffer;
}

export interface WorksShelf extends CastShelf {
  readonly works: readonly Work[];
  readonly relay: (from: number, standing: readonly StandingWork[]) => void;
  readonly moveTo: (index: number, foot: Vec3) => void;
}

export type StillShelf = Omit<WorksShelf, 'relay' | 'moveTo'>;

export const workVertexBuffer: GPUVertexBufferLayout = {
  arrayStride: WORK_VERTEX_FLOATS * 4,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }],
};

const PLACE_FLOATS = 3;

const placeVertexBuffer: GPUVertexBufferLayout = { arrayStride: PLACE_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] };

type Laid = CastingWork & Pick<StandingWork, 'copies' | 'place'>;

const NO_LOOK = [0, 0, 0, 0] as const;

export function rowsOf({ foot, ahead, own, copies = [{ foot, own }], place: { damp, rich, cold, aged } = PLACELESS }: Laid): Float32Array<ArrayBuffer> {
  const rows = new Float32Array(copies.length * ROCK_INSTANCE_FLOATS);
  copies.forEach((copy, index) => rows.set([...copy.foot, 1, ...ahead, copy.own, ...NO_LOOK, damp, rich, cold, aged], index * ROCK_INSTANCE_FLOATS));
  return rows;
}

function placedRows(device: GPUDevice, label: string, standing: readonly Laid[], works: readonly Pick<Cast, 'row' | 'many'>[]): GPUBuffer {
  const laid = works.reduce((sum, { many }) => sum + many, 0);
  const rows = new Float32Array(Math.max(1, laid) * ROCK_INSTANCE_FLOATS);
  standing.forEach((work, index) => rows.set(rowsOf(work), works[index]!.row * ROCK_INSTANCE_FLOATS));
  const placed = device.createBuffer({ label: `placed ${label}`, size: rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(placed, 0, rows);
  return placed;
}

const filledWith = (device: GPUDevice, label: string, data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: GPUBufferUsageFlags): GPUBuffer => {
  const buffer = device.createBuffer({ label, size: Math.max(WORK_VERTEX_FLOATS * 4, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, data);
  return buffer;
};

const rangesOf = (meshes: readonly Float32Array<ArrayBuffer>[]): ReadonlyMap<Float32Array<ArrayBuffer>, Pick<Cast, 'first' | 'count'>> => {
  let first = 0;
  return new Map(meshes.map((mesh) => {
    const range = { first, count: mesh.length / WORK_VERTEX_FLOATS };
    first += range.count;
    return [mesh, range] as const;
  }));
};

function rowedWorks(standing: readonly StandingWork[], ranges: ReturnType<typeof rangesOf>): readonly Work[] {
  let laid = 0;
  return standing.map(({ mesh, middle, within, reach, beyond = 0, copies }): Work => {
    const [row, many] = [laid, copies?.length ?? 1];
    laid += many;
    return { middle, within, reach, beyond, row, many, ...ranges.get(mesh)! };
  });
}

function joined(meshes: readonly Float32Array<ArrayBuffer>[]): Float32Array<ArrayBuffer> {
  const all = new Float32Array(meshes.reduce((sum, mesh) => sum + mesh.length, 0));
  let at = 0;
  for (const mesh of meshes) {
    all.set(mesh, at);
    at += mesh.length;
  }
  return all;
}

export function shelveStillWorks(device: GPUDevice, label: string, standing: readonly StandingWork[]): StillShelf {
  const meshes = [...new Set(standing.map(({ mesh }) => mesh))];
  const works = rowedWorks(standing, rangesOf(meshes));
  const { vertices, indices } = shareCorners(joined(meshes), WORK_VERTEX_FLOATS);
  return { works, vertices: filledWith(device, label, vertices, GPUBufferUsage.VERTEX), indices: filledWith(device, label, indices, GPUBufferUsage.INDEX), layout: workVertexBuffer, placed: placedRows(device, label, standing, works) };
}

export function shelveWorks(device: GPUDevice, label: string, standing: readonly StandingWork[]): WorksShelf {
  const meshes = [...new Set(standing.map(({ mesh }) => mesh))];
  const works = rowedWorks(standing, rangesOf(meshes));
  const vertices = filledWith(device, label, joined(meshes), GPUBufferUsage.VERTEX);
  const placed = placedRows(device, label, standing, works);
  return {
    works,
    vertices,
    layout: workVertexBuffer,
    placed,
    moveTo: (index, foot) => device.queue.writeBuffer(placed, works[index]!.row * ROCK_INSTANCE_FLOATS * 4, new Float32Array(foot)),
    relay: (from, moved) => moved.forEach((work, index) => {
      const { first, count, row, many } = works[from + index]!;
      if (work.mesh.length !== count * WORK_VERTEX_FLOATS || (work.copies?.length ?? 1) !== many) throw new Error(`${label} cannot be laid again with other pieces`);
      device.queue.writeBuffer(vertices, first * WORK_VERTEX_FLOATS * 4, work.mesh);
      device.queue.writeBuffer(placed, row * ROCK_INSTANCE_FLOATS * 4, rowsOf(work));
    }),
  };
}

export function shelveCasts(device: GPUDevice, label: string, standing: readonly CastingWork[]): CastShelf {
  const places = standing.map(({ mesh }) => placesOf(mesh));
  const all = new Float32Array(places.reduce((sum, own) => sum + own.length, 0));
  let first = 0;
  const works = standing.map(({ middle, reach }, index): Cast => {
    const own = places[index]!;
    const work = { middle, reach, first, count: own.length / PLACE_FLOATS, row: index, many: 1 };
    all.set(own, first * PLACE_FLOATS);
    first += work.count;
    return work;
  });
  const shared = shareCorners(all, PLACE_FLOATS);
  return { works, vertices: filledWith(device, label, shared.vertices, GPUBufferUsage.VERTEX), indices: filledWith(device, label, shared.indices, GPUBufferUsage.INDEX), layout: placeVertexBuffer, placed: placedRows(device, label, standing, works) };
}

export function createTempleCasts(device: GPUDevice, { shell, courts, statue, shrine, foot, ahead }: TempleMasses): CastShelf {
  const casting = (whole: Float32Array<ArrayBuffer>, standing: Standing, own: number): readonly CastingWork[] =>
    slicedAlong(whole, WORK_VERTEX_FLOATS, WORKS_SEEN.slice).map((mesh) => ({ mesh, ...standing, ...standingBall(mesh, WORK_VERTEX_FLOATS, standing), own }));
  return shelveCasts(device, 'temple shade', [...casting(shell, { foot: shrine.floor, ahead: shrine.front }, 0), ...[courts, statue].flatMap((mesh) => casting(mesh, { foot, ahead }, 1))]);
}

export function createTrailShelf(device: GPUDevice, trails: readonly SierraTrail[]): WorksShelf {
  return shelveWorks(device, 'mountain works', trails.map((trail) => {
    const mesh = trailWorks(trail);
    const { height, reach } = uprightBall([{ data: mesh, floats: WORK_VERTEX_FLOATS }]);
    return { mesh, foot: scale(trail.sierra.up, PLANET.radius), ahead: trail.sierra.ahead, own: 0, middle: scale(trail.sierra.up, PLANET.radius + height), reach, ...WORKS_SEEN.trail };
  }));
}

type Looking = Pick<FrameView, 'viewProjection' | 'camera'> & Partial<Pick<FrameView, 'mirror'>>;

export function shownIn(looking: Looking): (work: Pick<Work, 'middle' | 'within' | 'reach'> & Partial<Pick<Work, 'beyond'>>) => boolean {
  const sees = seenBy(looking);
  const timesFarther = timesFartherIn(looking);
  return ({ middle, within, reach, beyond = 0 }) => {
    const away = (distanceBetween(middle, looking.camera) - reach) * timesFarther;
    return away < within && (beyond === 0 || away >= beyond) && sees(middle, reach);
  };
}

type Run = Pick<Cast, 'first' | 'count' | 'row' | 'many'>;
const follows = (run: Run, next: Run): boolean => next.first === run.first && next.count === run.count && next.row === run.row + run.many;

export function drawWorks<Kind extends Cast>(pass: GPURenderPassEncoder, { works, vertices, indices }: Omit<CastShelf, 'works'> & { readonly works: readonly Kind[] }, isShown: (work: Kind) => boolean): number {
  let triangles = 0;
  pass.setVertexBuffer(0, vertices);
  if (indices) pass.setIndexBuffer(indices, 'uint32');
  let run: Run | undefined;
  const drawRun = ({ first, count, row, many }: Run): void => {
    if (indices) pass.drawIndexed(count, many, first, 0, row);
    else pass.draw(count, many, first, row);
    triangles += (count / 3) * many;
  };
  for (const work of works) {
    if (!isShown(work)) continue;
    if (run && follows(run, work)) {
      run = { ...run, many: run.many + work.many };
      continue;
    }
    if (run) drawRun(run);
    run = work;
  }
  if (run) drawRun(run);
  return triangles;
}

export const drawnTogether = (passes: readonly MountainWorksPass[]): MountainWorksPass => ({ draw: (pass, view) => passes.reduce((sum, { draw }) => sum + draw(pass, view), 0) });

export interface WorksBrush {
  readonly label: string;
  readonly code: string;
  readonly vertex: string;
  readonly fragment: string;
  readonly layout?: readonly GPUBindGroupLayoutEntry[];
  readonly entries?: readonly GPUBindGroupEntry[];
  readonly blend?: GPUBlendState;
  readonly isCovered?: boolean;
}

export function createMountainWorksPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shelf: WorksShelf, { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>): MountainWorksPass {
  const visibility = GPUShaderStage.FRAGMENT;
  const block: GPUTextureBindingLayout = { sampleType: 'float', viewDimension: '3d' };
  return createWorksPass(device, world, shelf, {
    label: 'mountain works',
    code: mountainWorksWgsl(plan),
    vertex: 'workVertex',
    fragment: 'workFragment',
    layout: [{ binding: 1, visibility, texture: block }, { binding: 2, visibility, sampler: { type: 'filtering' } }, { binding: 3, visibility, texture: block }],
    entries: [{ binding: 1, resource: grit.createView() }, { binding: 2, resource: gritSampler(device) }, { binding: 3, resource: lumps.createView() }],
  });
}

export function createWorksPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, shelf: StillShelf, { label, code, vertex, fragment, layout: more = [], entries = [], blend, isCovered = false }: WorksBrush): MountainWorksPass {
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }, ...more] });
  const module = shaderOf(device, { label, code });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: vertex, buffers: [workVertexBuffer] },
    fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, ...(blend && { blend }) }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: !blend, depthCompare: isCovered ? 'greater-equal' : 'greater' },
  });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: shelf.placed } }, ...entries] });
  return {
    draw: (pass, view) => {
      const isShown = shownIn(view);
      if (!shelf.works.some(isShown)) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      return drawWorks(pass, shelf, isShown);
    },
  };
}

export function createWorksCover(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, shelf: StillShelf, { label, code, vertex, fragment, layout: more = [], entries = [] }: Omit<WorksBrush, 'blend' | 'isCovered'>): (pass: GPURenderPassEncoder, view: Looking) => void {
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }, ...more] });
  const module = shaderOf(device, { label, code });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: vertex, buffers: [workVertexBuffer] },
    fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, writeMask: 0 }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater', depthBias: -WORKS_SEEN.coverBehind, depthBiasSlopeScale: -1 },
  });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: shelf.placed } }, ...entries] });
  return (pass, view) => {
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(1, group);
    drawWorks(pass, shelf, shownIn(view));
  };
}

export function createWorksShade(device: GPUDevice, map: TreeShadeMap, shelf: CastShelf): ShadeCaster {
  const label = 'mountain works cast';
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const module = shaderOf(device, { label, code: PLACED_CAST_WGSL });
  const pipelines = TREE_SHADE.reaches.map((reach) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach }, buffers: [shelf.layout] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  }));
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: map.casting } }, { binding: 1, resource: { buffer: shelf.placed } }] });
  let around: Vec3 = [0, 0, 0];
  const castsAt = (at: Vec3) => ({ middle, reach }: Cast): boolean => distanceBetween(middle, at) - reach < WORKS_SEEN.castsWithin;
  return {
    gather: (at) => {
      around = at;
    },
    draw: (pass, layer) => {
      const isCasting = castsAt(around);
      if (!shelf.works.some(isCasting)) return;
      pass.setPipeline(pipelines[layer]!.now);
      pass.setBindGroup(0, group);
      drawWorks(pass, shelf, isCasting);
    },
  };
}
