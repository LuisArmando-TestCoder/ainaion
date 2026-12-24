/** @central Who the open sand belongs to. Slow noises share it out between canyon country, where mesas crowd together, stretches where cacti stand, and stretches left to loose rocks, so that nothing planted by one rule can meet anything planted by another. Between canyon country and its neighbours lies a verge where neither plants. The CPU and the shaders read the same numbers. */
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from './noise.ts';
import { PLANET } from './terrain-params.ts';

export const SAND_LAND = {
  canyonMetres: 170,
  canyonAbove: -0.02,
  canyonVerge: 0.12,
  cactusMetres: 80,
  cactiFrom: -0.2,
  cactiFull: 0.4,
} as const;

export const SAND_LAND_SALT = { canyon: 220, cactus: 83 } as const;

const noiseOver = (metres: number, salt: number) => (up: Vec3, seed: number): number => {
  const across = PLANET.radius / metres;
  return gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt);
};

export const canyonAt = noiseOver(SAND_LAND.canyonMetres, SAND_LAND_SALT.canyon);
const cactusDriftAt = noiseOver(SAND_LAND.cactusMetres, SAND_LAND_SALT.cactus);

export const isCanyon = (up: Vec3, seed: number): boolean => canyonAt(up, seed) > SAND_LAND.canyonAbove;
export const isClearOfCanyon = (up: Vec3, seed: number): boolean => canyonAt(up, seed) < SAND_LAND.canyonAbove - SAND_LAND.canyonVerge;
export const isCactusLand = (up: Vec3, seed: number): boolean => isClearOfCanyon(up, seed) && cactusDriftAt(up, seed) > SAND_LAND.cactiFrom;

const f = (value: number): string => value.toFixed(6);

export const SAND_LAND_WGSL = `
fn isClearOfCanyon(up: vec3f) -> bool {
  return gradientNoise3(up * ${f(PLANET.radius / SAND_LAND.canyonMetres)}, SEED + ${SAND_LAND_SALT.canyon}u) < ${f(SAND_LAND.canyonAbove - SAND_LAND.canyonVerge)};
}

fn cactusShare(up: vec3f) -> f32 {
  return smoothstep(${f(SAND_LAND.cactiFrom)}, ${f(SAND_LAND.cactiFull)}, gradientNoise3(up * ${f(PLANET.radius / SAND_LAND.cactusMetres)}, SEED + ${SAND_LAND_SALT.cactus}u));
}
`;
