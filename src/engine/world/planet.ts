import { buildCellCube, CUBE_SIZE } from './cell-cube.ts';
import { partitionIntoChunks, type Chunking } from './chunks.ts';
import { generateColumns, isSolid, layerBottom, type Columns } from './columns.ts';
import { buildHexGrid, nearestCell, type HexGrid } from './hex-planet.ts';
import { PLANET } from './terrain-params.ts';

export interface Planet {
  readonly seed: number;
  readonly grid: HexGrid;
  readonly columns: Columns;
  readonly chunks: Chunking;
  readonly cellCube: Uint32Array;
}

export interface GroundHit {
  readonly cell: number;
  readonly radius: number;
}

export const HEADROOM_LAYERS = 3;

export function buildPlanet(seed: number): Planet {
  const grid = buildHexGrid(PLANET.frequency);
  return {
    seed,
    grid,
    columns: generateColumns(grid, seed),
    chunks: partitionIntoChunks(grid, PLANET.chunkFrequency),
    cellCube: buildCellCube(grid, CUBE_SIZE),
  };
}

function hasHeadroom(columns: Columns, cell: number, layer: number): boolean {
  for (let above = layer + 1; above <= layer + HEADROOM_LAYERS; above++) if (isSolid(columns, cell, above)) return false;
  return true;
}

export function standingSurface(planet: Planet, cell: number, radius: number, stepUp: number): number {
  const { columns } = planet;
  let layer = Math.min(PLANET.layers - 1, Math.floor((radius + stepUp - PLANET.radius) / PLANET.layerHeight) - 1);
  while (layer >= 0 && !(isSolid(columns, cell, layer) && hasHeadroom(columns, cell, layer))) layer--;
  if (layer >= 0) return layerBottom(layer + 1);
  let top = PLANET.layers - 1;
  while (top > 0 && !isSolid(columns, cell, top)) top--;
  return layerBottom(top + 1);
}

export function groundUnder(planet: Planet, direction: readonly [number, number, number], radius: number, stepUp: number, hint: number): GroundHit {
  const cell = nearestCell(planet.grid, direction, hint);
  return { cell, radius: standingSurface(planet, cell, radius, stepUp) };
}

export function topSurface(planet: Planet, cell: number): number {
  let top = PLANET.layers - 1;
  while (top > 0 && !isSolid(planet.columns, cell, top)) top--;
  return layerBottom(top + 1);
}

const CLEARANCE_STEP = 0.25;

export function solidAt(planet: Planet, point: readonly [number, number, number], hint: number): { readonly solid: boolean; readonly cell: number } {
  const radius = Math.hypot(...point);
  if (radius < PLANET.radius) return { solid: true, cell: hint };
  if (radius >= layerBottom(PLANET.layers)) return { solid: false, cell: hint };
  const cell = nearestCell(planet.grid, [point[0] / radius, point[1] / radius, point[2] / radius], hint);
  return { solid: isSolid(planet.columns, cell, Math.floor((radius - PLANET.radius) / PLANET.layerHeight)), cell };
}

export function clearFraction(planet: Planet, from: readonly [number, number, number], to: readonly [number, number, number]): number {
  const span = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const steps = Math.max(1, Math.ceil(span / CLEARANCE_STEP));
  let hint = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const probe = solidAt(planet, [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t], hint);
    hint = probe.cell;
    if (probe.solid) return (i - 1) / steps;
  }
  return 1;
}
