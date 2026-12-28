/** @central Where grass grows in the sand, and its two layers. The sand is mostly bare; slow noises gather the grass into thick patches with a soft, ragged edge, so there are open stretches and dense ones and little in between. The CPU and the shaders read the same numbers. */
import type { Vec3 } from '../math/vec3.ts';
import { FAR_CLUMPS, GRASS_LAYERS, NEAR_BLADES, type GrassLayer } from './grass-field.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { PLANET } from './terrain-params.ts';

export const SAND_GRASS = {
  regionMetres: 130,
  regionWeight: 0.5,
  patchMetres: 30,
  fringeMetres: 5,
  fringeWeight: 0.3,
  from: 0.06,
  full: 0.17,
  salt: 240,
  sandFrom: 0.55,
  sandFull: 0.8,
  shortest: 0.45,
  tallest: 0.95,
  tallMetres: 11,
  lowAtEdge: 0.45,
} as const;

export const SAND_BLADES: GrassLayer = {
  name: 'sand blades',
  dress: 'dune',
  spacing: 0.088,
  snapCells: 20,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 9,
  fadeEnd: 13,
  width: 0.034,
  tufts: 1,
  tallness: 1,
  groundLight: 0.45,
  cameraFadeStart: 14,
  cameraFadeEnd: 24,
  visibleFrom: 60,
  salt: 9,
  thinning: { from: 5, to: 11, keeps: 0.65, widens: 1.4 },
  slims: NEAR_BLADES.slims,
};

export const SAND_CLUMPS: GrassLayer = {
  name: 'sand clumps',
  dress: 'dune',
  spacing: 0.4,
  snapCells: 10,
  growsFrom: SAND_BLADES.fadeStart - 2.5,
  grownBy: SAND_BLADES.fadeEnd - 1,
  fadeStart: 40,
  fadeEnd: 54,
  width: 0.6,
  tufts: 9,
  tallness: 1.05,
  groundLight: 0.55,
  cameraFadeStart: 64,
  cameraFadeEnd: 100,
  visibleFrom: 150,
  salt: 11,
  ...FAR_CLUMPS,
};

export const ALL_GRASS: readonly GrassLayer[] = [...GRASS_LAYERS, SAND_BLADES, SAND_CLUMPS];

const noiseOver = (up: Vec3, metres: number, salt: number): number => {
  const across = PLANET.radius / metres;
  return gradientNoise3(up[0] * across, up[1] * across, up[2] * across, salt);
};

export function sandGrassAt(up: Vec3, seed: number): number {
  const { regionMetres, regionWeight, patchMetres, fringeMetres, fringeWeight, from, full, salt } = SAND_GRASS;
  const gathered = noiseOver(up, patchMetres, seed + salt) + regionWeight * noiseOver(up, regionMetres, seed + salt + 1) + fringeWeight * noiseOver(up, fringeMetres, seed + salt + 2);
  return smoothstep(from, full, gathered);
}

const f = (value: number): string => value.toFixed(6);
const layerOf = (metres: number, salt: number): string => `gradientNoise3(up * ${f(PLANET.radius / metres)}, SEED + ${salt}u)`;

export const SAND_GRASS_WGSL = `
fn sandGrassAt(up: vec3f) -> f32 {
  let gathered = ${layerOf(SAND_GRASS.patchMetres, SAND_GRASS.salt)} + ${f(SAND_GRASS.regionWeight)} * ${layerOf(SAND_GRASS.regionMetres, SAND_GRASS.salt + 1)} + ${f(SAND_GRASS.fringeWeight)} * ${layerOf(SAND_GRASS.fringeMetres, SAND_GRASS.salt + 2)};
  return smoothstep(${f(SAND_GRASS.from)}, ${f(SAND_GRASS.full)}, gathered);
}
`;

