/** @central Auroras built the way the sky builds them. Electrons fall along the field lines, which here run straight to the planet's centre, so the light is a thin swaying sheet on the sphere pulled out radially into vertical rays. Each altitude glows by its gas: a violet nitrogen fringe at the sharp lower border when the electrons hit hard, oxygen green through the body, oxygen red in the thin air on top. The storm in aurora-storm.ts drives brightness, depth and the slow red. The green and red lines lean towards the midnight palette of the land below, blended in OKLab by biome share. */
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { colourOf, fromOklab, toneOf, toOklab, type Colour } from './colour.ts';
import { AURORA_STORM, auroraStorm, flickerKept, type AuroraStorm } from './aurora-storm.ts';
import { smoothstep } from './noise.ts';
import { DAY_STATES, FLORA_BIOMES, rulingRoles } from './palettes.ts';
import type { BiomeShares } from './palette-blend.ts';
import { surfaceHeight } from './ground.ts';
import { PLANET } from './terrain-params.ts';

export const AURORA = {
  showsBelowSun: -0.04,
  fullBelowSun: -0.3,
  quietBorderMetres: 115,
  stormBorderMetres: 88,
  topMetres: 330,
  layers: 30,
  layersCrowdLow: 1.6,
  borderEdgeMetres: 5,
  fringeMetres: 14,
  greenScaleMetres: 55,
  stormShortens: 0.6,
  redFromMetres: 60,
  redFullMetres: 150,
  redScaleMetres: 160,
  rayLengthens: 0.9,
  curtainMetres: 300,
  sharpness: 8,
  redSharpness: 6,
  redShare: 0.14,
  swayMetres: 190,
  swayReachMetres: 46,
  swayPerSecond: 0.035,
  fadeFrom: -0.3,
  fadeFull: 0.2,
  rayMetres: 9,
  rayDriftPerSecond: 0.12,
  quietRays: 0.2,
  pulseMetres: 120,
  pathMetres: 60,
  steepestPath: 0.18,
  brightness: 3.4,
  lightness: 0.8,
  leastChroma: 0.14,
  followsBiome: 0.45,
  riseFrom: 0.02,
  riseFull: 0.14,
  leastPasses: 0.004,
  leastSky: 0.05,
} as const;

export const AURORA_LINES = {
  violet: [0.62, 0.2, 1.0],
  green: [0.22, 1.0, 0.3],
  red: [1.0, 0.07, 0.05],
} as const;

export interface AuroraTones {
  readonly low: Colour;
  readonly high: Colour;
}

export interface AuroraLight extends AuroraTones {
  readonly strength: number;
  readonly storm: AuroraStorm;
}

const MIDNIGHT = DAY_STATES[3];

function glowing(colour: Colour): Colour {
  const tone = toneOf(colour);
  return toOklab(colourOf({ hue: tone.hue, lightness: AURORA.lightness, chroma: Math.max(tone.chroma, AURORA.leastChroma) }));
}

const BIOME_GLOWS = FLORA_BIOMES.map((biome) => {
  const roles = rulingRoles(biome, MIDNIGHT);
  return { low: glowing(roles.dominant), high: glowing(roles.accent) };
});

function blendedGlow(biomes: BiomeShares, edge: keyof AuroraTones): Colour {
  const whole = FLORA_BIOMES.reduce((sum, biome) => sum + biomes[biome], 0) || 1;
  const lab = FLORA_BIOMES.reduce<[number, number, number]>((sum, biome, index) => {
    const share = biomes[biome] / whole;
    const glow = BIOME_GLOWS[index]![edge];
    return [sum[0] + glow[0] * share, sum[1] + glow[1] * share, sum[2] + glow[2] * share];
  }, [0, 0, 0]);
  return fromOklab(lab);
}

export function auroraTones(biomes: BiomeShares): AuroraTones {
  return { low: blendedGlow(biomes, 'low'), high: blendedGlow(biomes, 'high') };
}

export function auroraStrength(sunElevation: number): number {
  return 1 - smoothstep(AURORA.fullBelowSun, AURORA.showsBelowSun, sunElevation);
}

function leaning(line: Colour, tone: Colour): Colour {
  const from = toOklab(line);
  const to = toOklab(tone);
  const share = AURORA.followsBiome;
  return fromOklab([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share]);
}

export function auroraLines(tones: AuroraTones): AuroraTones {
  return { low: leaning(AURORA_LINES.green, tones.low), high: leaning(AURORA_LINES.red, tones.high) };
}

export function auroraBorder(energy: number): number {
  return AURORA.quietBorderMetres + (AURORA.stormBorderMetres - AURORA.quietBorderMetres) * energy;
}

const DARK: Colour = [0, 0, 0];

export function auroraOver(eye: Vec3, sun: Vec3, seed: number, seconds: number): AuroraLight {
  const up = normalize(eye);
  const strength = auroraStrength(dot(sun, up));
  const storm = auroraStorm(seconds);
  if (strength <= 0) return { low: DARK, high: DARK, strength: 0, storm };
  const radius = PLANET.radius + surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);
  const biome = biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed);
  return { ...auroraLines(auroraTones(biome)), strength, storm };
}

const f = (value: number): string => value.toFixed(4);

const TAU = 2 * Math.PI;

export const AURORA_WGSL = `
const AURORA_VIOLET = vec3f(${AURORA_LINES.violet.map(f).join(', ')});

struct AuroraSheet {
  thin: f32,
  wide: f32,
  ray: f32,
  shimmer: f32,
}

fn auroraSheet(radial: vec3f, storm: vec4f, seconds: f32) -> AuroraSheet {
  let flat = radial * (PLANET_RADIUS + ${f(AURORA.quietBorderMetres)});
  let swing = flat * ${f(1 / AURORA.swayMetres)} + vec3f(seconds * ${f(AURORA.swayPerSecond)});
  let swayAcross = gradientNoise3(swing, SEED + 95u);
  let swayAlong = gradientNoise3(swing + vec3f(17.3, -9.1, 4.7), SEED + 96u);
  let swayed = flat + vec3f(swayAcross, swayAlong, -swayAcross) * ${f(AURORA.swayReachMetres)};
  let across = abs(gradientNoise3(swayed * ${f(1 / AURORA.curtainMetres)}, SEED + 97u));
  let shown = smoothstep(${f(AURORA.fadeFrom)}, ${f(AURORA.fadeFull)}, swayAlong);
  var sheet: AuroraSheet;
  sheet.thin = exp(-across * ${f(AURORA.sharpness)}) * shown;
  sheet.wide = exp(-across * ${f(AURORA.redSharpness)}) * mix(1.0, shown, 0.5);
  sheet.ray = 0.5;
  sheet.shimmer = 0.0;
  if (sheet.thin > 0.01) {
    let streak = gradientNoise3(swayed * ${f(1 / AURORA.rayMetres)} + vec3f(seconds * ${f(AURORA.rayDriftPerSecond)}), SEED + 98u);
    sheet.ray = mix(0.5, smoothstep(-0.35, 0.45, streak), mix(${f(AURORA.quietRays)}, 1.0, storm.y));
    sheet.shimmer = sin(seconds * ${f(TAU * AURORA_STORM.flickerHertz)} + streak * 23.0);
    let pulse = 0.5 + 0.5 * sin(seconds * ${f(TAU / AURORA_STORM.pulseSeconds)} + swayAcross * 9.0 + dot(flat, vec3f(${f(TAU / AURORA.pulseMetres)})));
    sheet.thin *= mix(1.0, pulse * pulse, storm.z);
  }
  return sheet;
}

fn auroraLight(origin: vec3f, direction: vec3f, greenLine: vec3f, redLine: vec3f, storm: vec4f, seconds: f32, jitter: f32) -> vec3f {
  let rise = dot(direction, normalize(origin));
  if (rise < ${f(AURORA.riseFrom)}) {
    return vec3f(0.0);
  }
  let border = mix(${f(AURORA.quietBorderMetres)}, ${f(AURORA.stormBorderMetres)}, storm.y);
  let greenScale = ${f(AURORA.greenScaleMetres)} * mix(1.0, ${f(AURORA.stormShortens)}, storm.y);
  let depth = ${f(AURORA.topMetres)} - border;
  var light = vec3f(0.0);
  var below = 0.0;
  for (var layer = 0; layer < ${AURORA.layers}; layer++) {
    let above = pow(max((f32(layer) + jitter) / ${AURORA.layers}.0, 0.0), ${f(AURORA.layersCrowdLow)}) * depth;
    let thickness = above - below;
    below = above;
    let reach = raySphere(origin, direction, PLANET_RADIUS + border + above).y;
    if (reach <= 0.0) {
      continue;
    }
    let radial = normalize(origin + direction * reach);
    let sheet = auroraSheet(radial, storm, seconds);
    let path = thickness / max(dot(direction, radial), ${f(AURORA.steepestPath)});
    let tall = mix(1.0, 0.55 + sheet.ray, ${f(AURORA.rayLengthens)});
    let edge = smoothstep(0.0, ${f(AURORA.borderEdgeMetres)}, above);
    let violet = storm.y * exp(-above / ${f(AURORA.fringeMetres)}) * (1.0 + ${f(flickerKept('violet'))} * sheet.shimmer);
    let green = exp(-above / (greenScale * tall)) * (1.0 + ${f(flickerKept('green'))} * sheet.shimmer);
    let red = storm.w * ${f(AURORA.redShare)} * smoothstep(${f(AURORA.redFromMetres)}, ${f(AURORA.redFullMetres)}, above) * exp(-above / ${f(AURORA.redScaleMetres)});
    let prompt = sheet.thin * (0.35 + 0.65 * sheet.ray) * storm.x * edge;
    light += ((AURORA_VIOLET * violet + greenLine * green) * prompt + redLine * red * sheet.wide) * path;
  }
  return light * ${f(AURORA.brightness / AURORA.pathMetres)} * smoothstep(${f(AURORA.riseFrom)}, ${f(AURORA.riseFull)}, rise);
}

fn auroraPast(origin: vec3f, direction: vec3f, passes: vec3f, jitter: f32) -> vec3f {
  if (frame.auroraLow.a <= 0.0 || max(passes.r, max(passes.g, passes.b)) < ${f(AURORA.leastPasses)}) {
    return vec3f(0.0);
  }
  return auroraLight(origin, direction, frame.auroraLow.rgb, frame.auroraHigh.rgb, frame.auroraStorm, frame.camera.w, jitter) * frame.auroraLow.a;
}
`;

export const auroraSeenWgsl = (binding: number): string => `
@group(0) @binding(${binding}) var auroraVeil: texture_2d<f32>;

fn auroraSeen(pixel: vec2i) -> vec3f {
  if (frame.auroraLow.a <= 0.0) {
    return vec3f(0.0);
  }
  let veil = textureSampleLevel(auroraVeil, lutSampler, (vec2f(pixel) + vec2f(0.5)) / frame.screen.xy, 0.0);
  return veil.rgb / max(veil.a, ${f(AURORA.leastSky)});
}
`;
