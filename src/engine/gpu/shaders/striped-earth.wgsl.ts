/** @central The colours of the coloured ranges. Beds of clay and sandstone lie one over another at a slant and were bent when the hills rose, so each bed shows as a stripe that runs diagonally over ridge after ridge. Wide beds of one family of colour hold many thin ones of other colours. On the great mountain the beds lie level, so its stripes run round it one above another. STRIPES holds the beds, SIERRA_PAINT the colours. `stripesOn` gives the stripe of a spot and how far it is striped, for the ground and for the grass that grows on it. A planet without ranges carries none of this in its shaders. */
import type { PlanetRecipe } from '../../world/planet-recipe.ts';
import { f } from './wgsl-values.ts';

export const STRIPES = {
  dips: [0.55, 0.3, 0.78],
  lies: 0.62,
  climbs: 0.85,
  levelClimbs: 1.15,
  levelBends: 0.42,
  familyMetres: 9,
  bandMetres: 1.35,
  bandShare: 0.62,
  bends: 9,
  bendMetres: 44,
  ripples: 1.5,
  rippleMetres: 9,
  frays: 0.2,
  frayMetres: 0.625,
  rillMetres: 2.6,
  rillDark: 0.2,
  gritMetres: 0.2,
} as const;

export const SIERRA_PAINT = {
  families: [[0.5, 0.14, 0.065], [0.62, 0.25, 0.1], [0.72, 0.45, 0.17], [0.46, 0.115, 0.075], [0.4, 0.45, 0.4], [0.58, 0.2, 0.09]],
  bands: [[0.52, 0.12, 0.06], [0.8, 0.56, 0.24], [0.84, 0.75, 0.6], [0.33, 0.42, 0.42], [0.62, 0.26, 0.12], [0.42, 0.1, 0.075], [0.72, 0.36, 0.2]],
  tread: [0.66, 0.46, 0.32],
} as const;

const WAVES = [STRIPES.bendMetres, STRIPES.rippleMetres, STRIPES.frayMetres, STRIPES.rillMetres, STRIPES.gritMetres];

const colour = (value: readonly number[]): string => `vec3f(${value.map(f).join(', ')})`;
const table = (name: string, values: readonly (readonly number[])[]): string => `const ${name} = array<vec3f, ${values.length}>(${values.map(colour).join(', ')});`;

const UNSTRIPED_WGSL = `
fn stripedShare(direction: vec3f) -> f32 {
  return 0.0;
}

fn stripesOn(p: vec3f, up: vec3f, height: f32, away: f32, share: f32) -> vec4f {
  return vec4f(0.0);
}
`;

const stripedWgsl = ({ wgsl, share, slants }: NonNullable<PlanetRecipe['stripes']>): string => `
${wgsl}
fn stripedShare(direction: vec3f) -> f32 {
  return ${share}(direction);
}

${table('SIERRA_FAMILIES', SIERRA_PAINT.families)}
${table('SIERRA_BANDS', SIERRA_PAINT.bands)}

fn sierraFamily(index: f32) -> vec3f {
  return SIERRA_FAMILIES[hash3(vec3i(i32(index), 5, 1), 271u) % ${SIERRA_PAINT.families.length}u];
}

fn sierraBand(index: f32) -> vec3f {
  let pick = hash3(vec3i(i32(index), 9, 2), 272u);
  return SIERRA_BANDS[pick % ${SIERRA_PAINT.bands.length}u] * (0.88 + 0.24 * f32((pick >> 8u) & 0xffu) / 255.0);
}

fn stripedEarth(p: vec3f, height: f32, away: f32, slants: f32) -> vec3f {
  let waves = array<f32, 5>(${WAVES.map((metres) => f(1 / metres)).join(', ')});
  let seen = array<f32, 5>(1.0, 1.0, 1.0 - smoothstep(30.0, 90.0, away), 1.0 - smoothstep(60.0, 180.0, away), 1.0 - smoothstep(10.0, 40.0, away));
  var noise = array<f32, 5>();
  for (var wave = 0u; wave < 5u; wave++) {
    if (seen[wave] > 0.0) {
      noise[wave] = gradientNoise3(p * waves[wave], 273u + wave);
    }
  }
  let bent = ${f(STRIPES.bends)} * mix(${f(STRIPES.levelBends)}, 1.0, slants) * noise[0] + ${f(STRIPES.ripples)} * noise[1];
  let frayed = ${f(STRIPES.frays)} * noise[2] * seen[2];
  let bed = dot(p, normalize(${colour(STRIPES.dips)})) * ${f(STRIPES.lies)} * slants + height * mix(${f(STRIPES.levelClimbs)}, ${f(STRIPES.climbs)}, slants) + bent + frayed;
  let wide = bed * ${f(1 / STRIPES.familyMetres)};
  let thin = bed * ${f(1 / STRIPES.bandMetres)};
  let soft = clamp(away * 0.0022, 0.1, 0.5);
  let family = mix(sierraFamily(floor(wide)), sierraFamily(floor(wide) + 1.0), smoothstep(0.86, 1.0, fract(wide)));
  let band = mix(sierraBand(floor(thin)), sierraBand(floor(thin) + 1.0), smoothstep(1.0 - soft, 1.0, fract(thin)));
  let rill = smoothstep(0.1, 0.5, noise[3]) * seen[3];
  let grit = 1.0 + 0.12 * noise[4] * seen[4];
  return mix(family, band, ${f(STRIPES.bandShare)}) * (1.0 - ${f(STRIPES.rillDark)} * rill) * grit;
}

fn stripesOn(p: vec3f, up: vec3f, height: f32, away: f32, share: f32) -> vec4f {
  if (share <= 0.0) {
    return vec4f(0.0);
  }
  return vec4f(stripedEarth(p, height, away, ${slants}(up)), share);
}
`;

export const stripedEarthWgsl = ({ stripes }: PlanetRecipe): string => `
const SIERRA_TREAD = ${colour(SIERRA_PAINT.tread)};
${stripes ? stripedWgsl(stripes) : UNSTRIPED_WGSL}
`;
