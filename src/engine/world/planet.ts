import { createHeightGrid, type HeightGrid } from './height-grid.ts';
import { PLANET } from './terrain-params.ts';

export type Point = readonly [number, number, number];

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

export function surfaceRadius(planet: Planet, direction: Point): number {
  return PLANET.radius + planet.heights.heightAt(direction);
}

export function groundUnder(planet: Planet, direction: Point): GroundHit {
  return { radius: surfaceRadius(planet, direction) };
}

export function solidAt(planet: Planet, point: Point): boolean {
  const radius = Math.hypot(...point);
  if (radius < PLANET.radius) return true;
  if (radius >= PLANET.radius + PLANET.terrainCeiling) return false;
  return radius < surfaceRadius(planet, [point[0] / radius, point[1] / radius, point[2] / radius]);
}

const CLEARANCE_STEP = 0.25;

export function clearFraction(planet: Planet, from: Point, to: Point): number {
  const span = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const steps = Math.max(1, Math.ceil(span / CLEARANCE_STEP));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (solidAt(planet, [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t])) return (i - 1) / steps;
  }
  return 1;
}
