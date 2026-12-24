import { gridIndices } from '../mesh/indexed.ts';
import { buildLodIndices, LOD_STRIDES } from '../mesh/chunk-indices.ts';
import { sidePlanes, sphereTouches, type Plane } from '../math/frustum.ts';
import { type Vec3 } from '../math/vec3.ts';
import { CHUNK_COUNT, chunkAngularRadius, chunkCenter, meanQuadWidth } from '../world/cube-sphere.ts';
import { GIANT_PRINT, giantPrintHeight, giantPrintPlace, giantPrintsIn } from '../world/giant-print.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { Planet } from '../world/planet.ts';
import { PLANET } from '../world/terrain-params.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { terrainWgsl } from './shaders/terrain.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline } from './late-pipeline.ts';
import { HIDDEN, type Run, runsWhere } from './runs.ts';

const PATCH = gridIndices(GIANT_PRINT.gridSide);
const MAX_QUAD_ANGLE = 0.05;

export interface ChunkBounds {
  readonly center: Vec3;
  readonly angularRadius: number;
}

interface LodRange {
  readonly firstIndex: number;
  readonly indexCount: number;
}

export interface TerrainDraw {
  readonly chunks: number;
  readonly triangles: number;
}

export interface TerrainPass {
  readonly draw: (pass: GPURenderPassEncoder, camera: Vec3, viewProjection: ArrayLike<number>, giantPrints: Float32Array) => TerrainDraw;
}

function visible(chunk: ChunkBounds, camera: Vec3, distance: number): boolean {
  const cosine = (chunk.center[0] * camera[0] + chunk.center[1] * camera[1] + chunk.center[2] * camera[2]) / distance;
  const top = PLANET.radius + PLANET.terrainCeiling;
  const horizon = Math.acos(Math.min(PLANET.radius / Math.max(distance, PLANET.radius), 1)) + Math.acos(PLANET.radius / top);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) < horizon + chunk.angularRadius;
}

export function inView(chunk: ChunkBounds, planes: readonly Plane[]): boolean {
  const middle = PLANET.radius + PLANET.terrainCeiling / 2;
  const center: Vec3 = [chunk.center[0] * middle, chunk.center[1] * middle, chunk.center[2] * middle];
  return sphereTouches(planes, center, chunk.angularRadius * (PLANET.radius + PLANET.terrainCeiling) + PLANET.terrainCeiling / 2);
}

export function lodLevel(distanceToChunk: number): number {
  const quad = meanQuadWidth();
  let level = 0;
  while (level + 1 < LOD_STRIDES.length && (quad * LOD_STRIDES[level + 1]!) / Math.max(distanceToChunk, 1e-3) < MAX_QUAD_ANGLE) level++;
  return level;
}

function distanceToChunk(chunk: ChunkBounds, camera: Vec3): number {
  const r = PLANET.radius;
  const gap = Math.hypot(camera[0] - chunk.center[0] * r, camera[1] - chunk.center[1] * r, camera[2] - chunk.center[2] * r);
  return Math.max(gap - chunk.angularRadius * r, 0);
}

export function giantPrintsSeen(packed: Float32Array, camera: Vec3, planes: readonly Plane[]): readonly Run[] {
  const reach = 2 * GIANT_PRINT.reach * giantPrintHeight(packed);
  return runsWhere(giantPrintsIn(packed), (index) => {
    const at = giantPrintPlace(packed, index);
    return sphereTouches(planes, at, reach) && isOverHorizon(camera, at, reach) ? 0 : HIDDEN;
  });
}

export function createTerrainPass(device: GPUDevice, world: WorldResources, planet: Planet): TerrainPass {
  const lods = buildLodIndices();
  const totalIndices = lods.reduce((sum, lod) => sum + lod.indices.length, 0);
  const indices = device.createBuffer({ label: 'terrain lod indices', size: totalIndices * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  const ranges: LodRange[] = [];
  let offset = 0;
  for (const lod of lods) {
    device.queue.writeBuffer(indices, offset * 4, lod.indices);
    ranges.push({ firstIndex: offset, indexCount: lod.indices.length });
    offset += lod.indices.length;
  }
  const chunks: ChunkBounds[] = Array.from({ length: CHUNK_COUNT }, (_, chunk) => ({ center: chunkCenter(chunk), angularRadius: chunkAngularRadius(chunk) }));

  const module = device.createShaderModule({ label: 'terrain', code: terrainWgsl(planet.seed) });
  const pipeline = renderPipeline(device, {
    label: 'terrain',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });

  const patch = device.createBuffer({ label: 'giant prints', size: PATCH.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(patch, 0, PATCH as Uint32Array<ArrayBuffer>);
  const printPipeline = renderPipeline(device, {
    label: 'giant prints',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout] }),
    vertex: { module, entryPoint: 'printVertex' },
    fragment: { module, entryPoint: 'printFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });

  return {
    draw: (pass, camera, viewProjection, giantPrints) => {
      const planes = sidePlanes(viewProjection);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setIndexBuffer(indices, 'uint32');
      const distance = Math.hypot(...camera);
      const nearestFirst = chunks
        .map((chunk, index) => ({ index, chunk }))
        .filter(({ chunk }) => visible(chunk, camera, distance) && inView(chunk, planes))
        .map(({ index, chunk }) => ({ index, gap: distanceToChunk(chunk, camera) }))
        .sort((a, b) => a.gap - b.gap);
      let triangles = 0;
      nearestFirst.forEach(({ index, gap }) => {
        const range = ranges[lodLevel(gap)]!;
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
