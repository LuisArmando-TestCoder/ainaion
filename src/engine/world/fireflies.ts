/** @central Fireflies: small warm lights that drift and blink near the ground once the sun is low. They are scattered on a lattice around the being, thick inside gardens and sparse elsewhere, and each one wanders around its own spot on its own rhythm. */
import type { GrassLayer } from './grass-field.ts';
import { smoothstep } from './noise.ts';

export const FIREFLY_LAYER: GrassLayer = {
  name: 'fireflies',
  spacing: 3,
  snapCells: 4,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 46,
  fadeEnd: 60,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 260,
  cameraFadeEnd: 300,
  visibleFrom: 600,
  salt: 47,
};

export const FIREFLIES = {
  share: 0.3,
  gardenShare: 0.95,
  lowestMetres: 0.35,
  highestMetres: 2.4,
  wanderMetres: 1.5,
  wanderSeconds: 11,
  bobMetres: 0.25,
  blinkSeconds: 2.6,
  blinkSharpness: 1.5,
  size: 0.07,
  glow: [10, 2.6, 0.45],
  showsBelowSun: 0.14,
  fullBelowSun: -0.04,
  aboveSea: 0.2,
} as const;

export const FIREFLY_VERTICES = 6;
export const FIREFLY_FLOATS = 8;

export function fireflyStrength(sunElevation: number): number {
  return 1 - smoothstep(FIREFLIES.fullBelowSun, FIREFLIES.showsBelowSun, sunElevation);
}
