/** @central What the storm of the tree carries: grains, leaves, petals and sparks of light. Each piece starts at the trunk, is thrown up and outward along its own bearing, and comes down gracefully as the wind lets go of it. A piece is a pure function of its number and the time, so the picture needs no memory. */
import { TREE_STORM } from './tree-storm.ts';

export const STORM_DEBRIS = {
  pieces: 15000,
  startsAt: 2.5,
  endsAt: TREE_STORM.reach * 0.96,
  quickestSeconds: 4.2,
  slowestSeconds: 10,
  outwardCurve: 1.7,
  lowest: 0.15,
  highest: 17,
  lowShare: 0.68,
  swirl: 0.55,
  smallest: 0.006,
  largest: 0.034,
  streakSeconds: 0.022,
  sparkShare: 0.15,
  sparkStreak: 9,
  sparkWidth: 0.012,
  sparkLight: 6,
  petalShare: 0.16,
  leafShare: 0.24,
  visibleFrom: 420,
  fadesNearEye: 1.6,
  clearOfEye: 4,
} as const;

export const DEBRIS_VERTICES = 6;

export function debrisMetres(share: number): number {
  return STORM_DEBRIS.startsAt + (STORM_DEBRIS.endsAt - STORM_DEBRIS.startsAt) * (1 - (1 - share) ** STORM_DEBRIS.outwardCurve);
}

export function debrisRise(share: number): number {
  return Math.sqrt(share) * (1 - share) ** 1.5 * 2.3;
}
