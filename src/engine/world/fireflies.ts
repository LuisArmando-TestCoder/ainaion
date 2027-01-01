/** @central Fireflies, on every planet: pinpoint warm lights that wake one by one as the sun goes down over their own spot. Each glimmers in the grass where it lies, climbs from there into a slow wandering flight that follows the ground under it, and begins to blink; at dawn it sinks back. How they wake and how they melt into the distance are the formulas of engine/mappings/lights, and FIREFLIES.nightfall and FIREFLIES.afar hold their measures. They are scattered round the being in two layers: many close by, thick inside gardens, and a thin layer over the far land that is always there, so nothing is swapped as one walks. Only spots whose own sun is below SOWN_BELOW_SUN are sown, and they are sown anew with every step of the sun (`sunStepOf`), so none is drawn in daylight and none comes late when the hour is dragged. */
import { isNightNear, type LightAfar, type Nightfall } from '../mappings/lights/index.ts';
import { dot, length, normalize, type Vec3 } from '../math/vec3.ts';
import type { GrassLayer } from './grass-field.ts';
import { lampLight } from './lamp-light.ts';

const SOWN: Omit<GrassLayer, 'name' | 'spacing' | 'snapCells' | 'fadeStart' | 'fadeEnd' | 'salt'> = {
  growsFrom: 0,
  grownBy: 0,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 260,
  cameraFadeEnd: 300,
  visibleFrom: 600,
};

export const FIREFLY_LAYERS: readonly GrassLayer[] = [
  { ...SOWN, name: 'fireflies', spacing: 0.67, snapCells: 12, fadeStart: 27, fadeEnd: 60, salt: 47 },
  { ...SOWN, name: 'far fireflies', spacing: 3, snapCells: 6, fadeStart: 108, fadeEnd: 240, salt: 48 },
];

const NIGHTFALL: Nightfall = { wakesBelowSun: 0.16, lastBelowSun: -0.06, takes: 0.07, glimmersBy: 0.45, climbsFrom: 0.2 };

const AFAR: LightAfar = {
  size: 0.035,
  leastPixels: 1.6,
  airMetres: 170,
  airTakes: [1, 1.15, 1.6],
  softens: 0.6,
  gathers: { from: 30, to: 120, times: 6 },
  edge: { nearest: 0.45, fades: 0.35 },
};

export const FIREFLIES = {
  share: 0.3,
  gardenShare: 0.95,
  liesAtMetres: 0.03,
  lowestMetres: 0.35,
  highestMetres: 2.4,
  wanderMetres: 1.5,
  wanderSeconds: 11,
  bobMetres: 0.25,
  blinkSeconds: 2.6,
  blinkSharpness: 1.5,
  restingGlow: 0.3,
  coreShare: 0.3,
  haloLight: 0.12,
  glow: lampLight(26),
  aboveSea: 0.2,
  seaHides: [-0.15, 0.05],
  faintest: 0.0005,
  nightfall: NIGHTFALL,
  afar: AFAR,
} as const;

const SUN_STEP = 0.02;
export const SOWN_BELOW_SUN = NIGHTFALL.wakesBelowSun + SUN_STEP * Math.sqrt(3);

export const sunStepOf = (sun: Vec3): string => sun.map((share) => Math.round(share / SUN_STEP)).join(' ');

export const FIREFLY_VERTICES = 6;
export const FIREFLY_FLOATS = 8;

export function areFirefliesOut(layer: GrassLayer, centre: Vec3, sun: Vec3): boolean {
  const radius = length(centre);
  return isNightNear(FIREFLIES.nightfall, dot(normalize(centre), sun), layer.fadeEnd / radius);
}
