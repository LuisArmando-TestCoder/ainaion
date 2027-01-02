/** @central The light that lamps, lanterns and fires throw on what stands near them, and into the air. A solid kind with a SolidLight is a real light in every view: how high it burns, how far it reaches, its colour and how it wavers. LAMP_LIGHTS lists them. */
import { FIRE_COLOURS } from '../mappings/fire/index.ts';
import { LAMP_YELLOW } from './lamp-light.ts';

export interface SolidLight {
  readonly height: number;
  readonly reach: number;
  readonly colour: readonly [number, number, number];
  readonly strength: number;
  readonly wavers: number;
}

const lamp = { colour: LAMP_YELLOW, wavers: 0 } as const;
const fire = { colour: FIRE_COLOURS.body, wavers: 0.16 } as const;

export const LAMP_LIGHTS = {
  street: { ...lamp, height: 2.85, reach: 9, strength: 1.1 },
  pond: { ...lamp, height: 0.3, reach: 5, strength: 0.35 },
  campFire: { ...fire, height: 0.55, reach: 12, strength: 1.5 },
  fireBasket: { ...fire, height: 1.25, reach: 12, strength: 1.5 },
} as const satisfies Readonly<Record<string, SolidLight>>;

export const LAMP_LIGHT_REACH = {
  seenWithin: 110,
  fadesOver: 0.3,
  softenedMetres: 1.1,
  leastAmbient: 0.003,
  surfaceShare: 0.62,
  brightest: 0.5,
  glassWithin: 0.6,
  emberTint: [1, 0.5, 0.2],
  faces: 0.55,
  airShare: 0.007,
  fogPerMetre: 0.006,
  shadeSteps: 10,
  fewestShadeSteps: 2,
  shadePixels: 12,
  shadeOverlaps: 1.3,
  shadeMetres: 2.6,
  shadeThickness: 0.35,
  shadeDarkest: 0.25,
  dayGlow: 0.25,
} as const;
