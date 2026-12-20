import { type HexGrid } from './hex-planet.ts';
import { gradientNoise3 } from './noise.ts';
import { surfaceHeight } from './terrain.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export type Columns = Uint32Array;

export function layerBottom(layer: number): number {
  return PLANET.radius + layer * PLANET.layerHeight;
}

export function isSolid(columns: Columns, cell: number, layer: number): boolean {
  if (layer < 0) return true;
  if (layer >= PLANET.layers) return false;
  return ((columns[cell]! >>> layer) & 1) === 1;
}

export function columnBits(direction: readonly [number, number, number], seed: number): number {
  const r = PLANET.radius;
  const x = direction[0] * r;
  const y = direction[1] * r;
  const z = direction[2] * r;
  const surface = surfaceHeight(x, y, z, seed);
  let bits = 1;
  for (let layer = 1; layer < PLANET.layers; layer++) {
    const middle = (layer + 0.5) * PLANET.layerHeight;
    let density = surface - middle;
    if (Math.abs(density) < TERRAIN.overhangBand) {
      const radius = r + middle;
      const f = TERRAIN.overhangFrequency;
      density += TERRAIN.overhangAmplitude * gradientNoise3(direction[0] * radius * f, direction[1] * radius * f, direction[2] * radius * f, seed + 17);
    }
    if (density > 0) bits |= 1 << layer;
  }
  return bits >>> 0;
}

export function generateColumns(grid: HexGrid, seed: number): Columns {
  const columns = new Uint32Array(grid.cellCount);
  for (let cell = 0; cell < grid.cellCount; cell++) {
    columns[cell] = columnBits([grid.centers[cell * 3]!, grid.centers[cell * 3 + 1]!, grid.centers[cell * 3 + 2]!], seed);
  }
  return columns;
}

export function surfaceLayerBelow(columns: Columns, cell: number, radius: number): number {
  let layer = Math.min(PLANET.layers - 1, Math.floor((radius - PLANET.radius) / PLANET.layerHeight));
  while (layer >= 0 && !isSolid(columns, cell, layer)) layer--;
  return layer;
}
