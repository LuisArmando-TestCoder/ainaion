import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';

export const SPATIAL = {
  fullMetres: 2,
  rolloff: 1.4,
  farthestMetres: 70,
  quietestHeard: 0.02,
} as const;

export function loudnessAt(metres: number): number {
  if (metres >= SPATIAL.farthestMetres) return 0;
  return SPATIAL.fullMetres / (SPATIAL.fullMetres + SPATIAL.rolloff * (Math.max(metres, SPATIAL.fullMetres) - SPATIAL.fullMetres));
}

export function audible(source: Vec3, listener: Vec3, level: number): boolean {
  return loudnessAt(distanceBetween(source, listener)) * level > SPATIAL.quietestHeard;
}
