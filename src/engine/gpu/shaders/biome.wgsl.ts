import { type GroundTone, type MeadowShades, type Paint } from '../../world/meadow-paint.ts';
import { landGrowthWgsl } from '../../techniques/index.ts';
import { declaredWgsl, mostOfWgsl, type PlanetPlan, type PlanetRecipe, reshapedWgsl } from '../../world/planet-recipe.ts';

const vec3 = (paint: Paint): string => `vec3f(${paint.join(', ')})`;
const f = (value: number): string => value.toFixed(6);

const turningWgsl = (near: Paint, far: Paint | undefined): string => (far ? `mix(${vec3(near)}, ${vec3(far)}, grown.afar)` : vec3(near));

const laidWgsl = ({ where, shade, sunny, afar }: GroundTone): string => `  lush = mix(lush, mix(${turningWgsl(shade, afar?.shade)}, ${turningWgsl(sunny, afar?.sunny)}, patches), woven(${where.called}(normalize(p)), grown));
`;

export const shadedWgsl = ({ metres, finer, deep, light, afar }: MeadowShades): string => ` * mix(${turningWgsl(deep, afar?.deep)}, ${turningWgsl(light, afar?.light)}, woven(smoothstep(-0.42, 0.42, gradientNoise3(p * ${f(1 / metres)}, SEED + 47u) + 0.4 * gradientNoise3(p * ${f(1 / finer)}, SEED + 48u)), grown))`;

export const biomeReadings = ({ cover, grounds = [], clearings, tallGroves }: PlanetRecipe): Parameters<typeof declaredWgsl>[0] => [...cover.bare, ...(cover.mossed ?? []), ...(cover.shore ? [cover.shore] : []), ...cover.dryness, ...cover.cold, ...cover.salt, ...grounds.map(({ where }) => where), ...(clearings ? [clearings] : []), ...(tallGroves ? [tallGroves] : [])];

export const BIOME_WGSL = `struct Biome {
  rock: f32,
  snow: f32,
  meadow: f32,
  sand: f32,
  dry: f32,
  scree: f32,
  straw: f32,
  kept: f32,
}

`;

export function meadowColorWgsl({ meadow, grounds = [] }: Pick<PlanetRecipe, 'meadow' | 'grounds'>): string {
  const barren = grounds.filter(({ isBare }) => isBare);
  return `
const MEADOW = ${vec3(meadow.shade)};
const MEADOW_SUN = ${vec3(meadow.sunny)};
const STRAW = ${vec3(meadow.straw)};

${landGrowthWgsl(meadow.grows)}
fn meadowColor(p: vec3f, biome: Biome) -> vec3f {
  return meadowGrown(p, biome, growthOn(p, vec3f(0.0), 0.0));
}

fn meadowGrown(p: vec3f, biome: Biome, grown: Growth) -> vec3f {
  let patches = woven(smoothstep(-0.3, 0.5, gradientNoise3(p * 0.09, SEED + 15u) + 0.4 * gradientNoise3(p * 0.6, SEED + 16u)), grown);
  ${grounds.length > 0 ? 'var' : 'let'} lush = mix(${meadow.afar ? turningWgsl(meadow.shade, meadow.afar.shade) : 'MEADOW'}, ${meadow.afar ? turningWgsl(meadow.sunny, meadow.afar.sunny) : 'MEADOW_SUN'}, patches * 0.7 + 0.3 * smoothstep(0.2, 0.6, biome.dry));
${grounds.filter(({ isBare }) => !isBare).map(laidWgsl).join('')}  ${barren.length > 0 ? 'lush =' : 'return'} mix(lush, STRAW, smoothstep(0.0, 1.0, biome.straw * smoothstep(0.3, 0.7, biome.dry + 0.3)))${meadow.shades ? shadedWgsl(meadow.shades) : ''};
${barren.length > 0 ? `${barren.map(laidWgsl).join('')}  return lush;\n` : ''}}
`;
}

export function biomeWgsl({ recipe, seed }: PlanetPlan): string {
  const { terrain, biome: B, cover, driesToStraw } = recipe;
  const sandy = driesToStraw ? 0 : 1;
  return `
${declaredWgsl(biomeReadings(recipe), seed)}
const SNOW_LATITUDE = ${f(terrain.snowLatitude)};
const SNOW_BAND = ${f(B.snowBand)};
const SEA_LEVEL = ${f(terrain.seaLevel)};

${BIOME_WGSL}fn coldnessAt(up: vec3f, height: f32) -> f32 {
  return abs(up.y) + ${f(terrain.snowLapse)} * (height - ${f(B.snowReferenceHeight)});
}

fn biomeAt(p: vec3f, normal: vec3f) -> Biome {
  let radius = length(p);
  let up = p / radius;
  let steepness = 1.0 - dot(normal, up);
  let height = radius - PLANET_RADIUS;
  let bared = ${mostOfWgsl(cover.bare, 'up')};
  let rocky = max(bared, smoothstep(${f(B.rockSteepStart)}, ${f(B.rockSteepEnd)}, steepness + ${f(B.rockNoise)} * gradientNoise3(p * ${f(B.rockNoiseFrequency)}, SEED + 12u)));
  let dry = ${reshapedWgsl(cover.dryness, 'dryness(up * PLANET_RADIUS, SEED)', 'up')};
  let snowLine = ${reshapedWgsl(cover.cold, 'coldnessAt(up, height)', 'up')} + ${f(B.snowNoise)} * gradientNoise3(p * ${f(B.snowNoiseFrequency)}, SEED + 14u);
  let snowy = smoothstep(SNOW_LATITUDE, SNOW_LATITUDE + SNOW_BAND, snowLine) * (1.0 - smoothstep(${f(B.snowSteepStart)}, ${f(B.snowSteepEnd)}, steepness));
  let edge = ${f(B.edgeNoise)} * (gradientNoise3(p * ${f(B.edgeNoiseFrequency)}, SEED + 17u) + ${f(B.edgeDetail)} * gradientNoise3(p * ${f(B.edgeDetailFrequency)}, SEED + 18u));
  let green = 1.0 - smoothstep(${f(B.meadowDryStart)}, ${f(B.meadowDryEnd)}, dry + edge);
  let tundra = smoothstep(SNOW_LATITUDE - ${f(B.tundraBand)}, SNOW_LATITUDE - ${f(B.tundraGap)}, snowLine);
  let bare = (1.0 - rocky) * (1.0 - snowy);
  let open = bare * (1.0 - tundra);
  let salt = ${mostOfWgsl(cover.salt, 'up')};
  let others = 1.0 - salt;
  return Biome(
    salt + others * (rocky + bare * tundra),
    others * (1.0 - rocky) * snowy,
    others * open * (green + (1.0 - green) * ${f(1 - sandy)}),
    others * open * (1.0 - green) * ${f(sandy)},
    dry,
    smoothstep(SNOW_LATITUDE - ${f(B.screeBand)}, SNOW_LATITUDE + ${f(B.snowBand * 0.5)}, snowLine),
    4.0 * green * (1.0 - green),
    ${recipe.stripes ? 'salt' : 'max(salt, bared)'},
  );
}

${meadowColorWgsl(recipe)}`;
}

export const broadNormalWgsl = ({ biome }: PlanetRecipe): string => `
fn surfaceAlong(direction: vec3f) -> vec3f {
  return direction * (PLANET_RADIUS + terrainHeight(direction));
}

fn broadNormal(p: vec3f) -> vec3f {
  let up = normalize(p);
  let east = eastOf(up);
  let north = cross(up, east);
  let reach = ${f(biome.slopeSpan)} / PLANET_RADIUS;
  let across = surfaceAlong(normalize(up + east * reach)) - surfaceAlong(normalize(up - east * reach));
  let along = surfaceAlong(normalize(up + north * reach)) - surfaceAlong(normalize(up - north * reach));
  let normal = normalize(cross(across, along));
  return select(-normal, normal, dot(normal, up) > 0.0);
}
`;
