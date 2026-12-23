import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { GroundKind } from '../world/ground-kind.ts';
import type { Ground } from './walker.ts';

export type NoiseKind = 'footstep' | 'knock' | 'patter' | 'stroke';

export interface Noise {
  readonly kind: NoiseKind;
  readonly position: Vec3;
  readonly strength: number;
  readonly wet: boolean;
  readonly own: boolean;
  readonly ground: GroundKind;
}

export const UNKNOWN_GROUND: GroundKind = 'rock';

export interface Waters {
  readonly ground: Ground;
  readonly waterRadius: number;
}

export function underWater(position: Vec3, waters: Waters): boolean {
  return waters.ground.under(normalize(position)).radius < waters.waterRadius;
}

export function noiseAt(kind: NoiseKind, position: Vec3, strength: number, own: boolean, waters: Waters): Noise {
  const ground = waters.ground.kindAt?.(normalize(position)) ?? UNKNOWN_GROUND;
  return { kind, position, strength: Math.max(0, Math.min(1, strength)), wet: underWater(position, waters), own, ground };
}

export const WATER_SEARCH = { rings: [3, 7, 14, 26, 45], spokes: 12 } as const;

export function nearestWater(from: Vec3, forward: Vec3, waters: Waters): Vec3 | null {
  const up = normalize(from);
  const aside = cross(forward, up);
  if (underWater(from, waters)) return scale(up, waters.waterRadius);
  for (const ring of WATER_SEARCH.rings) {
    for (let spoke = 0; spoke < WATER_SEARCH.spokes; spoke++) {
      const angle = (2 * Math.PI * spoke) / WATER_SEARCH.spokes;
      const probe = add(from, add(scale(forward, Math.cos(angle) * ring), scale(aside, Math.sin(angle) * ring)));
      if (underWater(probe, waters)) return scale(normalize(probe), waters.waterRadius);
    }
  }
  return null;
}
