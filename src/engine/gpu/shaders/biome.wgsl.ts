import { mountWgsl } from '../../world/mount.ts';
import { saltFlatWgsl } from '../../world/salt-flat.ts';
import { sierraWgsl } from '../../world/sierra.ts';
import { BIOME as B, TERRAIN } from '../../world/terrain-params.ts';

const f = (value: number): string => value.toFixed(6);

export const biomeWgsl = (seed: number): string => `
${sierraWgsl(seed)}
${mountWgsl(seed)}
${saltFlatWgsl(seed)}
const MEADOW = vec3f(0.12, 0.185, 0.04);
const MEADOW_SUN = vec3f(0.27, 0.275, 0.06);
const STRAW = vec3f(0.47, 0.41, 0.17);
const SNOW_LATITUDE = ${f(TERRAIN.snowLatitude)};
const SNOW_BAND = ${f(B.snowBand)};
const SEA_LEVEL = ${f(TERRAIN.seaLevel)};

struct Biome {
  rock: f32,
  snow: f32,
  meadow: f32,
  sand: f32,
  dry: f32,
  scree: f32,
  straw: f32,
}

fn coldnessAt(up: vec3f, height: f32) -> f32 {
  return abs(up.y) + ${f(TERRAIN.snowLapse)} * (height - ${f(B.snowReferenceHeight)});
}

fn biomeAt(p: vec3f, normal: vec3f) -> Biome {
  let radius = length(p);
  let up = p / radius;
  let steepness = 1.0 - dot(normal, up);
  let height = radius - PLANET_RADIUS;
  let rocky = max(max(bareAt(up), mountBareAt(up)), smoothstep(${f(B.rockSteepStart)}, ${f(B.rockSteepEnd)}, steepness + ${f(B.rockNoise)} * gradientNoise3(p * ${f(B.rockNoiseFrequency)}, SEED + 12u)));
  let dry = greenedByMount(dryness(up * PLANET_RADIUS, SEED), up);
  let snowLine = warmedByMount(up) + coldnessAt(up, height) + ${f(B.snowNoise)} * gradientNoise3(p * ${f(B.snowNoiseFrequency)}, SEED + 14u);
  let snowy = smoothstep(SNOW_LATITUDE, SNOW_LATITUDE + SNOW_BAND, snowLine) * (1.0 - smoothstep(${f(B.snowSteepStart)}, ${f(B.snowSteepEnd)}, steepness));
  let edge = ${f(B.edgeNoise)} * (gradientNoise3(p * ${f(B.edgeNoiseFrequency)}, SEED + 17u) + ${f(B.edgeDetail)} * gradientNoise3(p * ${f(B.edgeDetailFrequency)}, SEED + 18u));
  let green = 1.0 - smoothstep(${f(B.meadowDryStart)}, ${f(B.meadowDryEnd)}, dry + edge);
  let tundra = smoothstep(SNOW_LATITUDE - ${f(B.tundraBand)}, SNOW_LATITUDE - ${f(B.tundraGap)}, snowLine);
  let bare = (1.0 - rocky) * (1.0 - snowy);
  let open = bare * (1.0 - tundra);
  let salt = saltOn(up);
  let others = 1.0 - salt;
  return Biome(
    salt + others * (rocky + bare * tundra),
    others * (1.0 - rocky) * snowy,
    others * open * green,
    others * open * (1.0 - green),
    dry,
    smoothstep(SNOW_LATITUDE - ${f(B.screeBand)}, SNOW_LATITUDE + ${f(B.snowBand * 0.5)}, snowLine),
    4.0 * green * (1.0 - green),
  );
}

fn meadowColor(p: vec3f, biome: Biome) -> vec3f {
  let patches = smoothstep(-0.3, 0.5, gradientNoise3(p * 0.09, SEED + 15u) + 0.4 * gradientNoise3(p * 0.6, SEED + 16u));
  let lush = mix(MEADOW, MEADOW_SUN, patches * 0.7 + 0.3 * smoothstep(0.2, 0.6, biome.dry));
  return mix(lush, STRAW, smoothstep(0.0, 1.0, biome.straw * smoothstep(0.3, 0.7, biome.dry + 0.3)));
}
`;

export const BROAD_NORMAL_WGSL = `
fn surfaceAlong(direction: vec3f) -> vec3f {
  return direction * (PLANET_RADIUS + terrainHeight(direction));
}

fn broadNormal(p: vec3f) -> vec3f {
  let up = normalize(p);
  var helper = vec3f(0.0, 1.0, 0.0);
  if (abs(up.y) > 0.9) {
    helper = vec3f(1.0, 0.0, 0.0);
  }
  let east = normalize(cross(helper, up));
  let north = cross(up, east);
  let reach = ${f(B.slopeSpan)} / PLANET_RADIUS;
  let across = surfaceAlong(normalize(up + east * reach)) - surfaceAlong(normalize(up - east * reach));
  let along = surfaceAlong(normalize(up + north * reach)) - surfaceAlong(normalize(up - north * reach));
  let normal = normalize(cross(across, along));
  return select(-normal, normal, dot(normal, up) > 0.0);
}
`;
