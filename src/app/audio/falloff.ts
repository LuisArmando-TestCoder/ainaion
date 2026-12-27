/** @central How far a sound carries and when it is over. `heardShare` is the share of a ringing that can still be heard: a bell that would fall from `peak` to `rest` is let go fifty decibels below its strike, so far fewer sound at once. */
import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';

export const SPATIAL = {
  fullMetres: 2,
  rolloff: 1.4,
  farthestMetres: 70,
  quietestHeard: 0.02,
} as const;

export const RUNG_OUT = 10 ** (-50 / 20);

export function heardShare(peak: number, rest: number): number {
  return Math.min(1, Math.log(1 / RUNG_OUT) / Math.log(peak / rest));
}

export function loudnessAt(metres: number): number {
  if (metres >= SPATIAL.farthestMetres) return 0;
  return SPATIAL.fullMetres / (SPATIAL.fullMetres + SPATIAL.rolloff * (Math.max(metres, SPATIAL.fullMetres) - SPATIAL.fullMetres));
}

export function audible(source: Vec3, listener: Vec3, level: number): boolean {
  return loudnessAt(distanceBetween(source, listener)) * level > SPATIAL.quietestHeard;
}
