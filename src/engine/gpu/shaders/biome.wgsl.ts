import { TERRAIN } from '../../world/terrain-params.ts';

export const BIOME_WGSL = `
const MEADOW = vec3f(0.25, 0.42, 0.12);
const MEADOW_SUN = vec3f(0.52, 0.56, 0.2);
const SNOW_LATITUDE = ${TERRAIN.snowLatitude};
const SNOW_LAPSE = ${TERRAIN.snowLapse};
const SEA_LEVEL = ${TERRAIN.seaLevel};

struct Biome {
  rock: f32,
  snow: f32,
  meadow: f32,
  sand: f32,
  dry: f32,
}

fn biomeAt(p: vec3f, normal: vec3f) -> Biome {
  let up = normalize(p);
  let steepness = 1.0 - dot(normal, up);
  let rock = smoothstep(0.16, 0.34, steepness + 0.12 * gradientNoise3(p * 0.2, SEED + 12u));
  let height = length(p) - PLANET_RADIUS;
  let shore = 1.0 - smoothstep(SEA_LEVEL + 0.15, SEA_LEVEL + 0.9, height);
  let dry = max(dryness(up * PLANET_RADIUS, SEED), shore);
  let snowLine = abs(up.y) + SNOW_LAPSE * (height - 8.0) + 0.04 * gradientNoise3(p * 0.15, SEED + 14u);
  let snow = smoothstep(SNOW_LATITUDE, SNOW_LATITUDE + 0.06, snowLine) * (1.0 - smoothstep(0.3, 0.5, steepness));
  let meadow = (1.0 - rock) * (1.0 - smoothstep(0.35, 0.65, dry)) * (1.0 - snow);
  return Biome(rock, snow, meadow, (1.0 - rock) * (1.0 - meadow) * (1.0 - snow), dry);
}

fn meadowColor(p: vec3f, dry: f32) -> vec3f {
  let patches = smoothstep(-0.3, 0.5, gradientNoise3(p * 0.09, SEED + 15u) + 0.4 * gradientNoise3(p * 0.6, SEED + 16u));
  return mix(MEADOW, MEADOW_SUN, patches * 0.7 + 0.3 * smoothstep(0.2, 0.6, dry));
}
`;
