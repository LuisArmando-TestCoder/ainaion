/** @central Who the open sand belongs to. Slow noises share it out between canyon country, where mesas crowd together, stretches left bare, and stretches left to loose rocks, so that nothing planted by one rule can meet anything planted by another. Between canyon country and its neighbours lies a verge where neither plants. The CPU and the shaders read the same numbers. */
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from './noise.ts';
import { PLANET } from './terrain-params.ts';

export const SAND_LAND = {
  canyonMetres: 170,
  canyonAbove: -0.02,
  canyonVerge: 0.12,
  bareMetres: 80,
  bareAbove: -0.2,
} as const;

export const SAND_LAND_SALT = { canyon: 220, bare: 83 } as const;

const noiseOver = (metres: number, salt: number) => (up: Vec3, seed: number): number => {
  const across = PLANET.radius / metres;
  return gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt);
};

export const canyonAt = noiseOver(SAND_LAND.canyonMetres, SAND_LAND_SALT.canyon);
const barenessAt = noiseOver(SAND_LAND.bareMetres, SAND_LAND_SALT.bare);

export const isCanyon = (up: Vec3, seed: number): boolean => canyonAt(up, seed) > SAND_LAND.canyonAbove;
export const isClearOfCanyon = (up: Vec3, seed: number): boolean => canyonAt(up, seed) < SAND_LAND.canyonAbove - SAND_LAND.canyonVerge;
export const isBareSand = (up: Vec3, seed: number): boolean => isClearOfCanyon(up, seed) && barenessAt(up, seed) > SAND_LAND.bareAbove;

const f = (value: number): string => value.toFixed(6);

export const SAND_LAND_WGSL = `
fn isClearOfCanyon(up: vec3f) -> bool {
  return gradientNoise3(up * ${f(PLANET.radius / SAND_LAND.canyonMetres)}, SEED + ${SAND_LAND_SALT.canyon}u) < ${f(SAND_LAND.canyonAbove - SAND_LAND.canyonVerge)};
}
`;
