/** @central Small white butterflies of light that live in the rays of the sun under trees. Nobody places them: each spot near the being asks the shade of the trees whether the sun reaches it while the air around it is dark, so they move on with the rays as the sun turns. One is drawn only while the eye can see the beam it flies in: the haze there must shine and stand out from the haze beside it, as SUNWINGS.beam says. In clear air, open sun or shade there are none. They are out only while the sun stands high enough. SUNWINGS holds how many, how high, how small and how bright they are. */
import type { GrassLayer } from './grass-field.ts';
import { smoothstep } from './noise.ts';

export const SUNWING_LAYER: GrassLayer = {
  name: 'sunwings',
  spacing: 0.9,
  snapCells: 10,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 125,
  fadeEnd: 155,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 165,
  cameraFadeEnd: 180,
  visibleFrom: 180,
  salt: 61,
};

export const SUNWINGS = {
  share: 0.85,
  greenest: 0.4,
  lowestMetres: 0.5,
  highestMetres: 90,
  staysLow: 1.2,
  ray: { spread: 3.5, lit: [0.35, 0.75], darkAround: [0.12, 0.4], keptFrom: 0.02 },
  beam: {
    core: 0.35,
    besideShare: 0.1,
    throughHaze: 0.16,
    haze: { beyond: 3, stands: [0.12, 0.3], againstSky: [0.03, 0.1] },
    crowns: { looks: 5, stretch: 5, stands: [0.2, 0.5], towardSun: [0.5, 0.78], closed: [0.5, 0.8] },
  },
  drifts: { along: 1.7, aside: 0.45, flutter: 0.09, seconds: 13 },
  halfLength: 0.055,
  wingSpan: 0.085,
  leastAngle: 0.0075,
  flapsPerSecond: 4.2,
  light: [3.6, 3.5, 3.15],
  veins: 7,
  hiddenNearEye: [0.7, 1.6],
  showsAboveSun: 0.08,
  fullAboveSun: 0.25,
} as const;

export const SUNWING_VERTICES = 12;
export const SUNWING_FLOATS = 8;

export function sunwingStrength(sunHeight: number): number {
  return smoothstep(SUNWINGS.showsAboveSun, SUNWINGS.fullAboveSun, sunHeight);
}
