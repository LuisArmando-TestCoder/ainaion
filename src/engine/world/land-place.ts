/** @central What the land of a planet says to whatever is on it, as a `Place` (engine/mappings/places). `landPlaceAt` answers on the processor for a way from the middle of the planet, once for a body or a plant; `landPlaceWgsl` writes its twin `landPlace` for a shader that already has the biome of the spot, and with `alone` also `landPlaceAt`, which finds the ground, its slope and its biome by itself and is meant for once in a plant and never for a pixel. Water makes damp (waterside.ts), and so do hollows of a moist land; a slope sheds its water and its soil and stays young; what leans away from the sun's path is shaded; slow patches over the land are older and wilder than others. Crowns, roofs and feet are not land: whoever knows of them adds them with `handedDown`. It needs terrainFieldWgsl, biomeWgsl, and for `alone` also broadNormalWgsl. */
import { f } from '../math/wgsl-values.ts';
import { dot, scale, type Vec3 } from '../math/vec3.ts';
import { PLACE_WGSL, type Place } from '../mappings/places/index.ts';
import type { Biome } from './biome.ts';
import { groundFacing } from './ground-kind.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { type Planet, surfaceRadius } from './planet.ts';
import type { PlanetPlan } from './planet-recipe.ts';
import { dampAt, watersideWgsl } from './waterside.ts';

export const LAND_PLACE = {
  patches: [{ every: 11, salt: 561, by: 1 }, { every: 2.7, salt: 562, by: 0.5 }],
  ages: { every: 46, salt: 563, by: 1.6, slopes: 0.8 },
  drains: [0.05, 0.4],
  steep: 0.5,
  parched: -0.6,
  gathers: 0.35,
  richest: { dry: -0.25, moist: 0.5, patchy: 0.35 },
  shades: 1.4,
  scree: 0.5,
} as const;

const L = LAND_PLACE;
const clamped = (value: number): number => Math.min(Math.max(value, -1), 1);
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

export function landPlaceOf({ recipe: { shape, terrain, cover }, seed }: PlanetPlan, at: Vec3, facing: Vec3, biome: Biome): Place {
  const radius = Math.hypot(...at);
  const up = scale(at, 1 / radius);
  const noise = (every: number, salt: number): number => gradientNoise3(at[0] / every, at[1] / every, at[2] / every, seed + salt);
  const steepness = 1 - dot(facing, up);
  const patchy = L.patches.reduce((sum, { every, salt, by }) => sum + by * noise(every, salt), 0);
  const moist = (1 - biome.dry) * (1 - smoothstep(L.drains[0], L.drains[1], steepness));
  const water = dampAt(cover, up, radius - shape.radius - terrain.seaLevel, seed);
  const leansFromSun = (facing[1] - up[1] * dot(facing, up)) * up[1];
  return {
    damp: mix(mix(L.parched, L.gathers * smoothstep(0, 0.5, patchy), moist), 1, water),
    steep: clamped(steepness / L.steep),
    shaded: clamped(L.shades * leansFromSun),
    rich: clamped(mix(-1, mix(L.richest.dry, L.richest.moist, moist), biome.meadow) + L.richest.patchy * patchy),
    cold: clamped(biome.snow + L.scree * biome.scree),
    aged: clamped(L.ages.by * noise(L.ages.every, L.ages.salt) - L.ages.slopes * steepness),
  };
}

export function landPlaceAt(planet: Planet, up: Vec3): Place {
  const at = scale(up, surfaceRadius(planet, up));
  const facing = groundFacing(planet, up);
  return landPlaceOf(planet, at, facing, planet.biomeAt(at, facing));
}

const noiseWgsl = ({ every, salt, by }: { readonly every: number; readonly salt: number; readonly by: number }): string => `${f(by)} * gradientNoise3(p / ${f(every)}, SEED + ${salt}u)`;

const ALONE_WGSL = `
fn landPlaceAt(up: vec3f) -> Place {
  let p = up * (PLANET_RADIUS + terrainHeight(up));
  let facing = broadNormal(p);
  return landPlace(p, facing, biomeAt(p, facing));
}
`;

export const landPlaceWgsl = ({ recipe: { cover } }: PlanetPlan, { alone = false }: { readonly alone?: boolean } = {}): string => `
${PLACE_WGSL}${watersideWgsl(cover)}
fn landPlace(p: vec3f, facing: vec3f, biome: Biome) -> Place {
  let radius = length(p);
  let up = p / radius;
  let steepness = 1.0 - dot(facing, up);
  let patchy = ${L.patches.map(noiseWgsl).join(' + ')};
  let moist = (1.0 - biome.dry) * (1.0 - smoothstep(${L.drains.map(f).join(', ')}, steepness));
  let water = dampAt(up, radius - PLANET_RADIUS - SEA_LEVEL);
  let leansFromSun = (facing.y - up.y * dot(facing, up)) * up.y;
  return Place(
    mix(mix(${f(L.parched)}, ${f(L.gathers)} * smoothstep(0.0, 0.5, patchy), moist), 1.0, water),
    clamp(steepness / ${f(L.steep)}, -1.0, 1.0),
    clamp(${f(L.shades)} * leansFromSun, -1.0, 1.0),
    clamp(mix(-1.0, mix(${f(L.richest.dry)}, ${f(L.richest.moist)}, moist), biome.meadow) + ${f(L.richest.patchy)} * patchy, -1.0, 1.0),
    clamp(biome.snow + ${f(L.scree)} * biome.scree, -1.0, 1.0),
    clamp(${noiseWgsl(L.ages)} - ${f(L.ages.slopes)} * steepness, -1.0, 1.0),
  );
}
${alone ? ALONE_WGSL : ''}`;
