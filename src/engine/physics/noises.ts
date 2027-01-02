import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { mostIn, type GroundKind } from '../world/ground-kind.ts';
import type { Ground } from './walker.ts';

export type NoiseKind = 'drip' | 'footstep' | 'hull' | 'knock' | 'oar' | 'patter' | 'plank' | 'sip' | 'stroke' | 'thud';

export interface Noise {
  readonly kind: NoiseKind;
  readonly position: Vec3;
  readonly strength: number;
  readonly wet: boolean;
  readonly waterDepth: number;
  readonly own: boolean;
  readonly ground: GroundKind;
}

export const UNKNOWN_GROUND: GroundKind = 'rock';

export interface Waters {
  readonly ground: Ground;
  readonly waterRadius: number;
}

export function waterDepthOver(position: Vec3, waters: Waters): number {
  return waters.waterRadius - waters.ground.under(normalize(position)).radius;
}

export function underWater(position: Vec3, waters: Waters): boolean {
  return waterDepthOver(position, waters) > 0;
}

export function noiseAt(kind: NoiseKind, position: Vec3, strength: number, own: boolean, waters: Waters): Noise {
  const mix = waters.ground.mixAt?.(normalize(position));
  const ground = mix ? mostIn(mix) : UNKNOWN_GROUND;
  const waterDepth = waterDepthOver(position, waters);
  return { kind, position, strength: Math.max(0, Math.min(1, strength)), wet: waterDepth > 0, waterDepth, own, ground };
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
