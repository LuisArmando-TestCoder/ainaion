/** @central How light colours the air, the clouds and the snow, after the Impressionists: what the light touches takes the hue of the light, what it misses takes the complement of that hue, and distance veils everything in both. IMPRESSION lists the light of each state of the day; `impressionOver` gives the two tints and the veil for one place, strongest over snow. Tints keep brightness, so they change colour and never exposure. */
import { biomeAt } from './biome.ts';
import { brightnessOf, colourOf, type Colour } from './colour.ts';
import { dayStateShares, sunOver, type StateShares } from './day-state.ts';
import { DAY_STATES, type DayState } from './palettes.ts';
import { normalize, scale, type Vec3 } from '../math/vec3.ts';
import { PLANET } from './terrain-params.ts';

export interface LightOfDay {
  readonly hue: number;
  readonly lightChroma: number;
  readonly shadeChroma: number;
  readonly veil: number;
}

export const IMPRESSION = {
  dawn: { hue: 25, lightChroma: 0.11, shadeChroma: 0.075, veil: 0.0075 },
  day: { hue: 92, lightChroma: 0.05, shadeChroma: 0.085, veil: 0.0036 },
  dusk: { hue: 52, lightChroma: 0.14, shadeChroma: 0.11, veil: 0.0062 },
  midnight: { hue: 235, lightChroma: 0.075, shadeChroma: 0.07, veil: 0.0046 },
} as const satisfies Record<DayState, LightOfDay>;

export const IMPRESSION_REACH = {
  awayFromSnow: 0.4,
  veilAwayFromSnow: 0.45,
  settlesWithin: 26,
  cloudDab: 1.5,
  airDab: 0.55,
  groundAwayFromSnow: 0.5,
} as const;

export interface Impression {
  readonly light: Colour;
  readonly shade: Colour;
  readonly veil: number;
  readonly snow: number;
}

const HALF_TURN = 180;
const TINT_LIGHTNESS = 0.75;

export function tintOf(hue: number, chroma: number): Colour {
  const colour = colourOf({ lightness: TINT_LIGHTNESS, chroma, hue });
  return scale(colour, 1 / brightnessOf(colour));
}

const TINTS = DAY_STATES.map((state) => {
  const { hue, lightChroma, shadeChroma, veil } = IMPRESSION[state];
  return { light: tintOf(hue, lightChroma), shade: tintOf(hue + HALF_TURN, shadeChroma), veil };
});

export function impressionOf(shares: StateShares, snow: number): Impression {
  const reach = IMPRESSION_REACH.awayFromSnow + (1 - IMPRESSION_REACH.awayFromSnow) * snow;
  const melted = (part: 'light' | 'shade'): Colour => [0, 1, 2].map((axis) => 1 + reach * (TINTS.reduce((sum, tint, state) => sum + tint[part][axis]! * shares[state]!, 0) - 1)) as unknown as Colour;
  const veil = TINTS.reduce((sum, tint, state) => sum + tint.veil * shares[state]!, 0);
  return { light: melted('light'), shade: melted('shade'), veil: veil * (IMPRESSION_REACH.veilAwayFromSnow + (1 - IMPRESSION_REACH.veilAwayFromSnow) * snow), snow };
}

export function impressionOver(eye: Vec3, sun: Vec3, seed: number): Impression {
  const up = normalize(eye);
  const { elevation, rising } = sunOver(sun, up);
  return impressionOf(dayStateShares(elevation, rising), biomeAt(scale(up, PLANET.radius), up, seed).snow);
}
