/** @central Fireflies: pinpoint warm lights, each a tiny bright core inside a faint soft halo, that drift and blink near the ground once the sun is low. They are scattered on a lattice around the being, thick inside gardens and sparse elsewhere, and each one wanders around its own spot on its own rhythm. A firefly kept a pixel wide far away spreads the same light over that pixel, and all of them dim smoothly with distance until they are gone. */
import type { GrassLayer } from './grass-field.ts';
import { lampLight } from './lamp-light.ts';
import { smoothstep } from './noise.ts';

export const FIREFLY_LAYER: GrassLayer = {
  name: 'fireflies',
  spacing: 0.67,
  snapCells: 12,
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
  size: 0.035,
  leastAngle: 0.004,
  dimsFromMetres: 5,
  dimsSharpness: 2,
  coreShare: 0.3,
  haloLight: 0.12,
  glow: lampLight(26),
  showsBelowSun: 0.14,
  fullBelowSun: -0.04,
  aboveSea: 0.2,
} as const;

export const FIREFLY_VERTICES = 6;
export const FIREFLY_FLOATS = 8;

export function fireflySpread(metres: number): number {
  const widened = Math.max(FIREFLIES.size, metres * FIREFLIES.leastAngle);
  return (FIREFLIES.size / widened) ** 2;
}

export function fireflyLightAt(metres: number): number {
  const reach = 1 - smoothstep(FIREFLIES.dimsFromMetres, FIREFLY_LAYER.fadeEnd, metres);
  return reach ** FIREFLIES.dimsSharpness * fireflySpread(metres);
}

export function fireflyStrength(sunElevation: number): number {
  return 1 - smoothstep(FIREFLIES.fullBelowSun, FIREFLIES.showsBelowSun, sunElevation);
}
