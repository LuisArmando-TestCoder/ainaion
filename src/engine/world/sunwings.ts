/** @central Small white butterflies of light that live in the rays of the sun under trees. Nobody places them: each spot near the being asks the shade of the trees whether the sun reaches it while the air around it is dark, so they are wherever a ray is, on any planet, and move on with the rays as the sun turns. They drift up and down their own ray, shine while they are in it and dim outside, and are out only while the sun stands high enough. SUNWINGS holds how many, how high, how small and how bright they are. */
import type { GrassLayer } from './grass-field.ts';
import { smoothstep } from './noise.ts';

export const SUNWING_LAYER: GrassLayer = {
  name: 'sunwings',
  spacing: 0.5,
  snapCells: 10,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 38,
  fadeEnd: 50,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 60,
  cameraFadeEnd: 80,
  visibleFrom: 120,
  salt: 61,
};

export const SUNWINGS = {
  share: 0.85,
  greenest: 0.4,
  lowestMetres: 0.5,
  highestMetres: 9,
  staysLow: 2,
  ray: { spread: 3.5, soft: 0.35, lit: [0.35, 0.75], darkAround: [0.12, 0.4], keptFrom: 0.02 },
  drifts: { along: 1.7, aside: 0.45, flutter: 0.09, seconds: 13 },
  halfLength: 0.055,
  wingSpan: 0.085,
  leastAngle: 0.0026,
  flapsPerSecond: 4.2,
  light: [3.6, 3.5, 3.15],
  veins: 7,
  hiddenNearEye: [0.7, 1.6],
  outsideRay: 0.1,
  showsAboveSun: 0.08,
  fullAboveSun: 0.25,
} as const;

export const SUNWING_VERTICES = 12;
export const SUNWING_FLOATS = 8;

export function sunwingStrength(sunHeight: number): number {
  return smoothstep(SUNWINGS.showsAboveSun, SUNWINGS.fullAboveSun, sunHeight);
}
