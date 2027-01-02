import { gridIndices } from '../mesh/indexed.ts';
import { buildLodIndices, LOD_STRIDES } from '../mesh/chunk-indices.ts';
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { cubeSphereOf } from '../world/cube-sphere.ts';
import { GIANT_PRINT, giantPrintHeight, giantPrintPlace, giantPrintsIn } from '../world/giant-print.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { LevelWater } from '../world/water-in-picture.ts';
import { isTiled } from '../world/ground-tiles.ts';
import { isClosingFrom, isOpenAt, type PlanetPlan } from '../world/planet-recipe.ts';
import type { PlanetShape } from '../world/terrain-params.ts';
import type { GroundPiece } from './ground-bake.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { terrainWgsl } from './shaders/terrain.wgsl.ts';
import type { GroundLayers } from './ground-layers.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { HIDDEN, type Run, runsWhere } from './runs.ts';

const PATCH = gridIndices(GIANT_PRINT.gridSide);
const MIRRORED_LEVEL = LOD_STRIDES.indexOf(2);

export const GROUND_LEVELS = { quadWithin: 0.05, strayWithin: 0.0005, nearest: 1e-3 } as const;
export const LEVEL_GROUND = { from: 24, widestQuad: 15, within: 1e-4 } as const;

interface LodRange {
  readonly firstIndex: number;
  readonly indexCount: number;
}

export interface TerrainDraw {
  readonly chunks: number;
  readonly triangles: number;
}

export interface TerrainPass {
  readonly draw: (pass: GPURenderPassEncoder, camera: Vec3, planes: readonly Plane[], giantPrints: Float32Array, mirroredBy?: number) => TerrainDraw;
  readonly seaSeen: (camera: Vec3, planes: readonly Plane[]) => readonly LevelWater[];
}

function visible({ radius }: PlanetShape, chunk: GroundPiece, camera: Vec3, distance: number): boolean {
  const cosine = (chunk.center[0] * camera[0] + chunk.center[1] * camera[1] + chunk.center[2] * camera[2]) / distance;
  const top = radius + Math.max(chunk.span.high, 0);
  const horizon = Math.acos(Math.min(radius / Math.max(distance, radius), 1)) + Math.acos(radius / top);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) < horizon + chunk.angularRadius;
}

export function inView({ radius, skirtDepth }: PlanetShape, chunk: GroundPiece, planes: readonly Plane[]): boolean {
  const { low, high } = { low: chunk.span.low - skirtDepth, high: chunk.span.high };
  const middle = radius + (low + high) / 2;
  const center: Vec3 = [chunk.center[0] * middle, chunk.center[1] * middle, chunk.center[2] * middle];
  return sphereTouches(planes, center, chunk.angularRadius * (radius + high) + (high - low) / 2);
}

const RIM_POINTS = 8;

function rimOf({ center, angularRadius }: GroundPiece): readonly Vec3[] {
  const aside = normalize(cross(center, Math.abs(center[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const over = cross(center, aside);
  const reach = Math.tan(angularRadius);
  return [center, ...Array.from({ length: RIM_POINTS }, (_, index): Vec3 => {
    const turn = (index / RIM_POINTS) * 2 * Math.PI;
    return normalize(add(center, add(scale(aside, reach * Math.cos(turn)), scale(over, reach * Math.sin(turn)))));
  })];
}

function coarsestLevel(allows: (stride: number, level: number) => boolean): number {
  const refused = LOD_STRIDES.findIndex((stride, level) => level > 0 && !allows(stride, level));
  return refused < 0 ? LOD_STRIDES.length - 1 : refused - 1;
}

const lodLevel = (quad: number, gap: number): number => coarsestLevel((stride) => (quad * stride) / Math.max(gap, GROUND_LEVELS.nearest) < GROUND_LEVELS.quadWithin);

const quadWidthOf = ({ radius, chunkQuads }: PlanetShape, angularRadius: number): number => (angularRadius * radius * Math.SQRT2) / chunkQuads;

export function tileLevel(shape: PlanetShape, { angularRadius, strays }: Pick<GroundPiece, 'angularRadius' | 'strays'>, gap: number): number {
  if (!strays) return 0;
  const quad = quadWidthOf(shape, angularRadius);
  const isFaithful = (stride: number, level: number): boolean => strays[level]! + (quad * stride) ** 2 / (4 * shape.radius) < GROUND_LEVELS.strayWithin * gap;
  return Math.min(lodLevel(quad, gap), coarsestLevel(isFaithful));
}

export const isLevelGround = ({ span: { low, high } }: Pick<GroundPiece, 'span'>): boolean => high - low < LEVEL_GROUND.within;

export function levelGroundStride(shape: PlanetShape, angularRadius: number): number {
  const quad = quadWidthOf(shape, angularRadius);
  return LOD_STRIDES.reduce((best, stride, level) => (quad * stride <= LEVEL_GROUND.widestQuad ? level : best), 0);
}

export const dipsUnder = ({ lowest }: Pick<GroundPiece, 'lowest'>, seaLevel: number): boolean => lowest < seaLevel;

export const seaOver = ({ center, angularRadius }: Pick<GroundPiece, 'center' | 'angularRadius'>, seaRadius: number): LevelWater => ({ middle: scale(center, seaRadius), reach: angularRadius * seaRadius });

function distanceToChunk({ radius: r }: PlanetShape, chunk: GroundPiece, camera: Vec3): number {
  const gap = Math.hypot(camera[0] - chunk.center[0] * r, camera[1] - chunk.center[1] * r, camera[2] - chunk.center[2] * r);
  return Math.max(gap - chunk.angularRadius * r, 0);
}

export function giantPrintsSeen(packed: Float32Array, camera: Vec3, planes: readonly Plane[]): readonly Run[] {
  return runsWhere(giantPrintsIn(packed), (index) => {
    const at = giantPrintPlace(packed, index);
    const reach = 2 * GIANT_PRINT.reach * giantPrintHeight(packed, index);
    return sphereTouches(planes, at, reach) && isOverHorizon(camera, at, reach) ? 0 : HIDDEN;
  });
}

export function createTerrainPass(device: GPUDevice, world: WorldResources, layers: GroundLayers, plan: PlanetPlan): TerrainPass {
  const { shape, terrain: { seaLevel } } = plan.recipe;
  const quad = cubeSphereOf(shape).meanQuadWidth();
  const levelAt = isTiled(shape)
    ? (piece: GroundPiece, gap: number, isMirrored: boolean) => Math.max(tileLevel(shape, piece, gap), isMirrored ? MIRRORED_LEVEL : 0)
    : (_: GroundPiece, gap: number) => lodLevel(quad, gap);
  const lods = buildLodIndices(shape.chunkQuads);
  const totalIndices = lods.reduce((sum, lod) => sum + lod.indices.length, 0);
  const indices = device.createBuffer({ label: 'terrain lod indices', size: totalIndices * Uint16Array.BYTES_PER_ELEMENT, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  const ranges: LodRange[] = [];
  let offset = 0;
  for (const lod of lods) {
    device.queue.writeBuffer(indices, offset * Uint16Array.BYTES_PER_ELEMENT, lod.indices);
    ranges.push({ firstIndex: offset, indexCount: lod.indices.length });
    offset += lod.indices.length;
  }

  const module = shaderOf(device, { label: 'terrain', code: terrainWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label: 'terrain',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layers.layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });

  const patch = device.createBuffer({ label: 'giant prints', size: PATCH.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(patch, 0, PATCH as Uint32Array<ArrayBuffer>);
  const printPipeline = renderPipeline(device, {
    label: 'giant prints',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layers.layout] }),
    vertex: { module, entryPoint: 'printVertex' },
    fragment: { module, entryPoint: 'printFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });

  const open = new WeakMap<GroundPiece, boolean>();
  const strideOf = (piece: GroundPiece, gap: number, isMirrored: boolean): number => {
    const level = levelAt(piece, gap, isMirrored);
    return isLevelGround(piece) && gap > LEVEL_GROUND.from ? Math.max(level, levelGroundStride(shape, piece.angularRadius)) : level;
  };
  const isWhollyOpen = (piece: GroundPiece): boolean => {
    if (!plan.recipe.openings?.length) return false;
    const known = open.get(piece);
    if (known !== undefined) return known;
    const whole = rimOf(piece).every((up) => isOpenAt(plan, up));
    open.set(piece, whole);
    return whole;
  };

  return {
    seaSeen: (camera, planes) => {
      const distance = Math.hypot(...camera);
      return world.ground.pieces()
        .filter((piece) => dipsUnder(piece, seaLevel) && visible(shape, piece, camera, distance) && inView(shape, piece, planes))
        .map((piece) => seaOver(piece, shape.radius + seaLevel));
    },
    draw: (pass, camera, planes, giantPrints, mirroredBy) => {
      if (mirroredBy === undefined) world.ground.attend(camera);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, layers.group);
      pass.setIndexBuffer(indices, 'uint16');
      const distance = Math.hypot(...camera);
      const isClosing = isClosingFrom(plan, camera);
      const nearestFirst = world.ground.pieces()
        .filter((piece) => visible(shape, piece, camera, distance) && inView(shape, piece, planes) && (isClosing || !isWhollyOpen(piece)) && !(mirroredBy !== undefined && shape.radius + piece.span.high < mirroredBy))
        .map((piece) => {
          const gap = distanceToChunk(shape, piece, camera);
          return { index: piece.index, gap, level: strideOf(piece, gap, mirroredBy !== undefined) };
        })
        .sort((a, b) => a.gap - b.gap);
      let triangles = 0;
      nearestFirst.forEach(({ index, level }) => {
        const range = ranges[level]!;
        pass.drawIndexed(range.indexCount, 1, range.firstIndex, 0, index);
        triangles += range.indexCount / 3;
      });
      const prints = giantPrintsSeen(giantPrints, camera, planes);
      if (prints.length > 0) {
        pass.setPipeline(printPipeline.now);
        pass.setIndexBuffer(patch, 'uint32');
        for (const { first, count } of prints) {
          pass.drawIndexed(PATCH.length, count, 0, 0, first);
          triangles += (count * PATCH.length) / 3;
        }
      }
      const drawn = nearestFirst.length;
      return { chunks: drawn, triangles };
    },
  };
}
