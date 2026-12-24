import type { FaceSpot } from './cube-sphere.ts';
import type { Point } from './biome.ts';
import { createHeightGrid, type HeightGrid } from './height-grid.ts';
import { PLANET } from './terrain-params.ts';


export interface Planet {
  readonly seed: number;
  readonly heights: HeightGrid;
}

export interface GroundHit {
  readonly radius: number;
}

export function buildPlanet(seed: number): Planet {
  return { seed, heights: createHeightGrid(seed) };
}

export function surfaceRadius(planet: Planet, direction: Point, spot?: FaceSpot): number {
  return PLANET.radius + planet.heights.heightAt(direction, spot);
}

export function groundUnder(planet: Planet, direction: Point, spot?: FaceSpot): GroundHit {
  return { radius: surfaceRadius(planet, direction, spot) };
}

export function solidAt(planet: Planet, point: Point): boolean {
  const radius = Math.hypot(...point);
  if (radius < PLANET.radius) return true;
  if (radius >= PLANET.radius + PLANET.terrainCeiling) return false;
  return radius < surfaceRadius(planet, [point[0] / radius, point[1] / radius, point[2] / radius]);
}
