/** @central Draws what stands on the mountains: the fences of the coloured ranges, and the shade that the temple casts. Each work is one still mesh, drawn whole or not at all by its distance, the view and the horizon; the same works cast into the shade pictures beside the trees and rocks. WORKS_SEEN holds how far off each is drawn. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { slicedAlong, type Standing, standingBall, uprightBall } from '../mesh/measured.ts';
import { trailWorks } from '../mesh/mountain-works.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { seenBy } from '../world/in-view.ts';
import type { SierraTrail } from '../world/sierra-trails.ts';
import type { Temple } from '../world/temple.ts';
import { PLANET } from '../world/terrain-params.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { ROCK_INSTANCE_FLOATS } from './rock-lists.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { timesFartherIn } from './salt-mirror.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { mountainWorksWgsl } from './shaders/mountain-works.wgsl.ts';
import { ROCK_CAST_WGSL } from './shaders/rock-cast.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const WORKS_SEEN = { trail: { within: 130 }, castsWithin: 90, slice: 48 } as const;

export interface TempleMasses extends Pick<Temple, 'foot' | 'ahead' | 'shrine'> {
  readonly shell: Float32Array<ArrayBuffer>;
  readonly courts: Float32Array<ArrayBuffer>;
  readonly statue: Float32Array<ArrayBuffer>;
}

export interface MountainWorks {
  readonly temple: TempleMasses | undefined;
  readonly trails: readonly SierraTrail[];
}

export interface MountainWorksPass {
  readonly draw: (pass: GPURenderPassEncoder, view: Looking) => number;
}

export interface StandingWork {
  readonly mesh: Float32Array<ArrayBuffer>;
  readonly foot: Vec3;
  readonly ahead: Vec3;
  readonly own: number;
  readonly middle: Vec3;
  readonly within: number;
  readonly reach: number;
  readonly onlyCasts?: boolean;
}

interface Work {
  readonly middle: Vec3;
  readonly within: number;
  readonly reach: number;
  readonly first: number;
  readonly count: number;
  readonly onlyCasts: boolean;
}

export interface WorksShelf {
  readonly works: readonly Work[];
  readonly vertices: GPUBuffer;
  readonly placed: GPUBuffer;
  readonly relay: (from: number, standing: readonly StandingWork[]) => void;
  readonly moveTo: (index: number, foot: Vec3) => void;
}

export const workVertexBuffer: GPUVertexBufferLayout = {
  arrayStride: WORK_VERTEX_FLOATS * 4,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }],
};

const rowOf = ({ foot, ahead, own }: StandingWork): Float32Array<ArrayBuffer> => new Float32Array([...foot, 1, ...ahead, own]);

export function shelveWorks(device: GPUDevice, label: string, standing: readonly StandingWork[]): WorksShelf {
  const meshes = [...new Set(standing.map(({ mesh }) => mesh))];
  const vertices = device.createBuffer({ label, size: Math.max(WORK_VERTEX_FLOATS * 4, meshes.reduce((sum, mesh) => sum + mesh.byteLength, 0)), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  let offset = 0;
  const ranges = new Map(meshes.map((mesh) => {
    device.queue.writeBuffer(vertices, offset, mesh);
    const range = { first: offset / (WORK_VERTEX_FLOATS * 4), count: mesh.length / WORK_VERTEX_FLOATS };
    offset += mesh.byteLength;
    return [mesh, range] as const;
  }));
  const works = standing.map(({ mesh, middle, within, reach, onlyCasts = false }): Work => ({ middle, within, reach, onlyCasts, ...ranges.get(mesh)! }));
  const rows = new Float32Array(Math.max(1, standing.length) * ROCK_INSTANCE_FLOATS);
  standing.forEach((work, index) => rows.set(rowOf(work), index * ROCK_INSTANCE_FLOATS));
  const placed = device.createBuffer({ label: `placed ${label}`, size: rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(placed, 0, rows);
  return {
    works,
    vertices,
    placed,
    moveTo: (index, foot) => device.queue.writeBuffer(placed, index * ROCK_INSTANCE_FLOATS * 4, new Float32Array(foot)),
    relay: (from, moved) => moved.forEach((work, index) => {
      const { first, count } = works[from + index]!;
      if (work.mesh.length !== count * WORK_VERTEX_FLOATS) throw new Error(`${label} cannot be laid again with other pieces`);
      device.queue.writeBuffer(vertices, first * WORK_VERTEX_FLOATS * 4, work.mesh);
      device.queue.writeBuffer(placed, (from + index) * ROCK_INSTANCE_FLOATS * 4, rowOf(work));
    }),
  };
}

export function createWorksShelf(device: GPUDevice, { temple, trails }: MountainWorks): WorksShelf {
  const casting = (whole: TempleMasses['shell'], standing: Standing, own: number): readonly StandingWork[] =>
    slicedAlong(whole, WORK_VERTEX_FLOATS, WORKS_SEEN.slice).map((mesh) => ({ mesh, ...standing, ...standingBall(mesh, WORK_VERTEX_FLOATS, standing), own, within: 0, onlyCasts: true }));
  return shelveWorks(device, 'mountain works', [
    ...(temple ? [...casting(temple.shell, { foot: temple.shrine.floor, ahead: temple.shrine.front }, 0), ...[temple.courts, temple.statue].flatMap((mesh) => casting(mesh, { foot: temple.foot, ahead: temple.ahead }, 1))] : []),
    ...trails.map((trail): StandingWork => {
      const mesh = trailWorks(trail);
      const { height, reach } = uprightBall([{ data: mesh, floats: WORK_VERTEX_FLOATS }]);
      return { mesh, foot: scale(trail.sierra.up, PLANET.radius), ahead: trail.sierra.ahead, own: 0, middle: scale(trail.sierra.up, PLANET.radius + height), reach, ...WORKS_SEEN.trail };
    }),
  ]);
}

type Looking = Pick<FrameView, 'viewProjection' | 'camera'> & Partial<Pick<FrameView, 'mirror'>>;

export function shownIn(looking: Looking): (work: Pick<Work, 'middle' | 'within' | 'reach'> & Partial<Work>) => boolean {
  const sees = seenBy(looking);
  const timesFarther = timesFartherIn(looking);
  return ({ middle, within, reach, onlyCasts }) => !onlyCasts && (distanceBetween(middle, looking.camera) - reach) * timesFarther < within && sees(middle, reach);
}

function drawWorks(pass: GPURenderPassEncoder, { works, vertices }: WorksShelf, isShown: (work: Work) => boolean): number {
  let triangles = 0;
  pass.setVertexBuffer(0, vertices);
  works.forEach((work, index) => {
    if (!isShown(work)) return;
    pass.draw(work.count, 1, work.first, index);
    triangles += work.count / 3;
  });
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
}

export const createMountainWorksPass = (device: GPUDevice, world: WorldResources, plan: PlanetPlan, shelf: WorksShelf): MountainWorksPass =>
  createWorksPass(device, world, shelf, { label: 'mountain works', code: mountainWorksWgsl(plan), vertex: 'workVertex', fragment: 'workFragment' });

export function createWorksPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, shelf: WorksShelf, { label, code, vertex, fragment, layout: more = [], entries = [], blend }: WorksBrush): MountainWorksPass {
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }, ...more] });
  const module = shaderOf(device, { label, code });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: vertex, buffers: [workVertexBuffer] },
    fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, ...(blend && { blend }) }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: !blend, depthCompare: 'greater' },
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

export function createWorksShade(device: GPUDevice, map: TreeShadeMap, shelf: WorksShelf): ShadeCaster {
  const label = 'mountain works cast';
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const module = shaderOf(device, { label, code: ROCK_CAST_WGSL });
  const pipelines = TREE_SHADE.reaches.map((reach) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach }, buffers: [workVertexBuffer] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  }));
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: map.casting } }, { binding: 1, resource: { buffer: shelf.placed } }] });
  let around: Vec3 = [0, 0, 0];
  const castsAt = (at: Vec3) => ({ middle, reach }: Work): boolean => distanceBetween(middle, at) - reach < WORKS_SEEN.castsWithin;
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
