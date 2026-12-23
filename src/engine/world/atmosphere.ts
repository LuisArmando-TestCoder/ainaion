import { PLANET } from './terrain-params.ts';

export type Rgb = readonly [number, number, number];

export interface AtmosphereMedia {
  readonly rayleighScattering: Rgb;
  readonly rayleighHeight: number;
  readonly mieScattering: number;
  readonly mieAbsorption: number;
  readonly mieHeight: number;
  readonly mieG: number;
  readonly ozoneAbsorption: Rgb;
  readonly ozoneCenter: number;
  readonly ozoneWidth: number;
  readonly groundAlbedo: number;
}

export const EARTH_ATMOSPHERE_KM = 100;

export const EARTH_MEDIA_PER_KM: AtmosphereMedia = {
  rayleighScattering: [5.802e-3, 13.558e-3, 33.1e-3],
  rayleighHeight: 8,
  mieScattering: 3.996e-3,
  mieAbsorption: 4.4e-3,
  mieHeight: 1.2,
  mieG: 0.8,
  ozoneAbsorption: [0.65e-3, 1.881e-3, 0.085e-3],
  ozoneCenter: 25,
  ozoneWidth: 30,
  groundAlbedo: 0.3,
};

export function scaleMedia(media: AtmosphereMedia, unitsPerKm: number): AtmosphereMedia {
  const perUnit = (value: number): number => value / unitsPerKm;
  const rgbPerUnit = (rgb: Rgb): Rgb => [perUnit(rgb[0]), perUnit(rgb[1]), perUnit(rgb[2])];
  return {
    rayleighScattering: rgbPerUnit(media.rayleighScattering),
    rayleighHeight: media.rayleighHeight * unitsPerKm,
    mieScattering: perUnit(media.mieScattering),
    mieAbsorption: perUnit(media.mieAbsorption),
    mieHeight: media.mieHeight * unitsPerKm,
    mieG: media.mieG,
    ozoneAbsorption: rgbPerUnit(media.ozoneAbsorption),
    ozoneCenter: media.ozoneCenter * unitsPerKm,
    ozoneWidth: media.ozoneWidth * unitsPerKm,
    groundAlbedo: media.groundAlbedo,
  };
}

export const ATMOSPHERE = scaleMedia(EARTH_MEDIA_PER_KM, PLANET.atmosphereHeight / EARTH_ATMOSPHERE_KM);

export const NIGHT_SKY = {
  ambient: [0.1, 0.12, 0.3] as Rgb,
} as const;

export const MOONLIGHT = {
  fullMoonFraction: 0.012,
  tint: [0.82, 0.88, 1.0] as Rgb,
} as const;
