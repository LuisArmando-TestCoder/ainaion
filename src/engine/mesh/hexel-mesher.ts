import type { Vec3 } from '../math/vec3.ts';
import { isSolid, layerBottom, type Columns } from '../world/columns.ts';
import { cellCenter, cellCorner, cellDegree, cellNeighbor, type HexGrid } from '../world/hex-planet.ts';
import { PLANET } from '../world/terrain-params.ts';

export const FLOATS_PER_VERTEX = 8;
export const BYTES_PER_VERTEX = 20;
export const AO_STEP = 0.24;

export interface ChunkMesh {
  readonly vertices: ArrayBuffer;
  readonly vertexCount: number;
  readonly indices: Uint32Array;
}

interface Builder {
  readonly vertices: number[];
  readonly indices: number[];
}

function ambient(occluders: number): number {
  return 1 - AO_STEP * occluders;
}

function emitFan(builder: Builder, points: readonly Vec3[], aos: readonly number[], normal: Vec3, tint: number): void {
  const base = builder.vertices.length / FLOATS_PER_VERTEX;
  points.forEach((p, i) => builder.vertices.push(p[0], p[1], p[2], normal[0], normal[1], normal[2], aos[i]!, tint));
  const a = points[0]!;
  const b = points[1]!;
  const c = points[2]!;
  const ex = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ey = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const facing = (ex[1]! * ey[2]! - ex[2]! * ey[1]!) * normal[0] + (ex[2]! * ey[0]! - ex[0]! * ey[2]!) * normal[1] + (ex[0]! * ey[1]! - ex[1]! * ey[0]!) * normal[2];
  const closed = points.length > 4;
  const last = closed ? points.length : points.length - 1;
  for (let i = 1; i < last; i++) {
    const next = closed && i === points.length - 1 ? 1 : i + 1;
    if (facing >= 0) builder.indices.push(base, base + i, base + next);
    else builder.indices.push(base, base + next, base + i);
  }
}

function at(direction: Vec3, radius: number): Vec3 {
  return [direction[0] * radius, direction[1] * radius, direction[2] * radius];
}

function cap(builder: Builder, grid: HexGrid, columns: Columns, cell: number, layer: number, top: boolean, tint: number): void {
  const center = cellCenter(grid, cell);
  const degree = cellDegree(grid, cell);
  const radius = layerBottom(top ? layer + 1 : layer);
  const probe = top ? layer + 1 : layer - 1;
  const cornerAo: number[] = [];
  const points: Vec3[] = [at(center, radius)];
  for (let k = 0; k < degree; k++) {
    points.push(at(cellCorner(grid, cell, k), radius));
    const occluders = Number(isSolid(columns, cellNeighbor(grid, cell, k - 1), probe)) + Number(isSolid(columns, cellNeighbor(grid, cell, k), probe));
    cornerAo.push(ambient(occluders));
  }
  const centerAo = cornerAo.slice(0, degree).reduce((sum, value) => sum + value, 0) / degree;
  emitFan(builder, points, [centerAo, ...cornerAo], top ? center : [-center[0], -center[1], -center[2]], tint);
}

function wall(builder: Builder, grid: HexGrid, columns: Columns, cell: number, bottom: number, top: number, k: number, tint: number): void {
  const a = cellCorner(grid, cell, k);
  const b = cellCorner(grid, cell, k + 1);
  const r0 = layerBottom(bottom);
  const r1 = layerBottom(top + 1);
  const outward = cellNeighbor(grid, cell, k);
  const floor = Number(isSolid(columns, outward, bottom - 1));
  const sideBelow = (neighbor: number): number => Number(isSolid(columns, cellNeighbor(grid, cell, neighbor), bottom));
  const sideAbove = (neighbor: number): number => Number(isSolid(columns, cellNeighbor(grid, cell, neighbor), top));
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const c = cellCenter(grid, cell);
  const n = [mid[0] - c[0], mid[1] - c[1], mid[2] - c[2]];
  const radial = n[0]! * mid[0] + n[1]! * mid[1] + n[2]! * mid[2];
  const flat = [n[0]! - mid[0] * radial, n[1]! - mid[1] * radial, n[2]! - mid[2] * radial];
  const l = Math.hypot(flat[0]!, flat[1]!, flat[2]!) || 1;
  emitFan(
    builder,
    [at(a, r0), at(b, r0), at(b, r1), at(a, r1)],
    [ambient(floor + sideBelow(k - 1)), ambient(floor + sideBelow(k + 1)), ambient(sideAbove(k + 1) * 0.5), ambient(sideAbove(k - 1) * 0.5)],
    [flat[0]! / l, flat[1]! / l, flat[2]! / l],
    tint,
  );
}

function walls(builder: Builder, grid: HexGrid, columns: Columns, cell: number, k: number, tint: number): void {
  const outward = cellNeighbor(grid, cell, k);
  let runStart = -1;
  for (let layer = 0; layer <= PLANET.layers; layer++) {
    const exposed = layer < PLANET.layers && isSolid(columns, cell, layer) && !isSolid(columns, outward, layer);
    if (exposed && runStart < 0) runStart = layer;
    if (!exposed && runStart >= 0) {
      wall(builder, grid, columns, cell, runStart, layer - 1, k, tint);
      runStart = -1;
    }
  }
}

function pack(builder: Builder): ChunkMesh {
  const vertexCount = builder.vertices.length / FLOATS_PER_VERTEX;
  const vertices = new ArrayBuffer(vertexCount * BYTES_PER_VERTEX);
  const floats = new Float32Array(vertices);
  const bytes = new Int8Array(vertices);
  const unsigned = new Uint8Array(vertices);
  const v = builder.vertices;
  for (let i = 0; i < vertexCount; i++) {
    const from = i * FLOATS_PER_VERTEX;
    const to = i * BYTES_PER_VERTEX;
    floats.set([v[from]!, v[from + 1]!, v[from + 2]!], to / 4);
    bytes[to + 12] = Math.round(v[from + 3]! * 127);
    bytes[to + 13] = Math.round(v[from + 4]! * 127);
    bytes[to + 14] = Math.round(v[from + 5]! * 127);
    unsigned[to + 16] = Math.round(Math.min(Math.max(v[from + 6]!, 0), 1) * 255);
    unsigned[to + 17] = Math.round(Math.min(Math.max(v[from + 7]!, 0), 1) * 255);
  }
  return { vertices, vertexCount, indices: new Uint32Array(builder.indices) };
}

export function meshChunk(grid: HexGrid, columns: Columns, cells: Uint32Array, tintOf: (cell: number) => number): ChunkMesh {
  const builder: Builder = { vertices: [], indices: [] };
  for (const cell of cells) {
    const bits = columns[cell]!;
    if (bits === 0) continue;
    const degree = cellDegree(grid, cell);
    const tint = tintOf(cell);
    for (let layer = 0; layer < PLANET.layers; layer++) {
      if (!isSolid(columns, cell, layer)) continue;
      if (!isSolid(columns, cell, layer + 1)) cap(builder, grid, columns, cell, layer, true, tint);
      if (layer > 0 && !isSolid(columns, cell, layer - 1)) cap(builder, grid, columns, cell, layer, false, tint);
    }
    for (let k = 0; k < degree; k++) walls(builder, grid, columns, cell, k, tint);
  }
  return pack(builder);
}
