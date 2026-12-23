/** @central Auroras whose tones belong to the land below. The low and high edges of the curtains take the hues of the midnight palette that rules each biome under the viewer, blended in OKLab by the biome shares so the lights change gracefully while walking from one biome into the next. They show only once the sun has sunk. */
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { colourOf, fromOklab, toneOf, toOklab, type Colour } from './colour.ts';
import { smoothstep } from './noise.ts';
import { DAY_STATES, FLORA_BIOMES, rulingRoles } from './palettes.ts';
import type { BiomeShares } from './palette-blend.ts';
import { surfaceHeight } from './terrain.ts';
import { PLANET } from './terrain-params.ts';

export const AURORA = {
  showsBelowSun: -0.04,
  fullBelowSun: -0.3,
  baseMetres: 110,
  topMetres: 300,
  layers: 14,
  curtainMetres: 340,
  rayMetres: 26,
  driftPerSecond: 0.012,
  sharpness: 5,
  brightness: 1.6,
  lightness: 0.8,
  leastChroma: 0.14,
  riseFrom: 0.04,
  riseFull: 0.22,
} as const;

export interface AuroraTones {
  readonly low: Colour;
  readonly high: Colour;
}

export interface AuroraLight extends AuroraTones {
  readonly strength: number;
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

export function auroraOver(eye: Vec3, sun: Vec3, seed: number): AuroraLight {
  const up = normalize(eye);
  const strength = auroraStrength(dot(sun, up));
  if (strength <= 0) return { low: [0, 0, 0], high: [0, 0, 0], strength: 0 };
  const radius = PLANET.radius + surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);
  const biome = biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed);
  return { ...auroraTones(biome), strength };
}

const f = (value: number): string => value.toFixed(4);

export const AURORA_WGSL = `
fn auroraLight(origin: vec3f, direction: vec3f, lowTone: vec3f, highTone: vec3f, seconds: f32) -> vec3f {
  let up = normalize(origin);
  let rise = dot(direction, up);
  if (rise < ${f(AURORA.riseFrom)}) {
    return vec3f(0.0);
  }
  var light = vec3f(0.0);
  for (var layer = 0; layer < ${AURORA.layers}; layer++) {
    let share = (f32(layer) + 0.5) / ${AURORA.layers}.0;
    let reach = mix(${f(AURORA.baseMetres)}, ${f(AURORA.topMetres)}, share) / rise;
    let at = origin + direction * reach;
    let flat = at - up * dot(at, up);
    let sweep = gradientNoise3(flat * ${f(1 / AURORA.curtainMetres)} + vec3f(seconds * ${f(AURORA.driftPerSecond)}), SEED + 95u);
    let curtain = exp(-abs(sweep) * ${f(AURORA.sharpness)});
    let rays = 0.55 + 0.45 * gradientNoise3(flat * ${f(1 / AURORA.rayMetres)}, SEED + 96u);
    let fade = smoothstep(0.0, 0.2, share) * (1.0 - share) * (1.0 - share);
    light += mix(lowTone, highTone, share) * curtain * rays * fade;
  }
  return light * ${f((AURORA.brightness * 4) / AURORA.layers)} * smoothstep(${f(AURORA.riseFrom)}, ${f(AURORA.riseFull)}, rise);
}
`;
