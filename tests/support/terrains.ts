import { dot, normalize, type Vec3 } from '../../src/engine/math/vec3.ts';
import type { Terrain } from '../../src/engine/life/pathfinding.ts';

export const SPHERE_RADIUS = 420;
export const ORIGIN: Vec3 = [0, 0, 1];
export const EAST: Vec3 = [1, 0, 0];
export const NORTH: Vec3 = [0, 1, 0];

export interface Local {
  readonly east: number;
  readonly north: number;
}

export function pointAt(east: number, north: number, height = 0): Vec3 {
  return normalize([east / SPHERE_RADIUS, north / SPHERE_RADIUS, 1]).map((value) => value * (SPHERE_RADIUS + height)) as unknown as Vec3;
}

export function localOf(direction: Vec3): Local {
  const up = normalize(direction);
  return { east: (dot(up, EAST) / up[2]) * SPHERE_RADIUS, north: (dot(up, NORTH) / up[2]) * SPHERE_RADIUS };
}

export function shapedTerrain(heightAt: (local: Local) => number, waterRadius = 0): Terrain {
  return { under: (direction) => ({ radius: SPHERE_RADIUS + heightAt(localOf(direction)) }), waterRadius };
}

export const FLAT = shapedTerrain(() => 0);
