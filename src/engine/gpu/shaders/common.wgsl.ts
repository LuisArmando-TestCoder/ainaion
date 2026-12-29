import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { OPEN_TO_THE_SUN_WGSL } from '../../world/airship/index.ts';
import { NIGHT_SKY } from '../../world/atmosphere.ts';
import { SKY_LIGHT } from '../../world/sky-light.ts';
import { TO_SATURN } from '../../world/saturn.ts';
import { DIG } from '../../world/dug-volume.ts';
import { worldWgsl } from '../../world/world.wgsl.ts';
import { GIANT_GROUND_WGSL, GIANT_PRINT_WGSL } from '../../world/giant-print.ts';
import { FRAME } from '../frame-layout.ts';
import { cubeSphereWgsl } from './terrain-field.wgsl.ts';
import { CASTER_STRUCT_WGSL } from './casters.wgsl.ts';
import { RAY_SPHERE_WGSL } from './ray-sphere.wgsl.ts';
import { TREE_SHADE_LENSES } from './tree-shade.wgsl.ts';
import { vec3 } from './wgsl-values.ts';
import { ATMOSPHERE_LOOKUP_WGSL, ATMOSPHERE_MEDIA_WGSL } from './atmosphere.wgsl.ts';

export const SKY_WGSL = `
const NIGHT_LIGHT = vec3f(${NIGHT_SKY.ambient.map((channel) => channel.toFixed(4)).join(', ')});
const PI = 3.14159265;

${RAY_SPHERE_WGSL}
fn henyeyGreenstein(cosine: f32, g: f32) -> f32 {
  let g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * cosine, 0.0), 1.5));
}
`;

export const skyWgsl = ({ recipe: { sunlight, airship }, seed }: PlanetPlan): string => `
const SUN_COLOR = ${vec3(sunlight)};${airship?.shadeWgsl(seed) ?? OPEN_TO_THE_SUN_WGSL}${SKY_WGSL}`;

export const AMBIENT_WGSL = `
fn skyFacing(n: vec3f, up: vec3f, sun: vec3f) -> vec3f {
  let day = smoothstep(-0.25, 0.35, dot(up, sun));
  let tint = mix(frame.skyAway.rgb, frame.skyToward.rgb, 0.5 + 0.5 * dot(n, frame.skyAcross.xyz));
  let saturn = ${vec3(SKY_LIGHT.saturnShine)} * frame.skyAcross.w * max(0.3 + 0.7 * dot(n, ${vec3(TO_SATURN)}), 0.0);
  return mix(NIGHT_LIGHT, vec3f(0.30, 0.36, 0.50), day) * tint + saturn;
}

fn skyAmbient(n: vec3f, sun: vec3f) -> vec3f {
  return skyFacing(n, n, sun);
}

fn groundLight(n: vec3f, up: vec3f, sun: vec3f, sunLight: vec3f) -> vec3f {
  return frame.groundBounce.rgb * sunLight * max(dot(up, sun), 0.0) * (0.5 - 0.5 * dot(n, up));
}
`;

export const WORLD_BINDINGS_WGSL = `
${TREE_SHADE_LENSES.wgsl}${CASTER_STRUCT_WGSL}
${GIANT_PRINT_WGSL}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> heights: array<f32>;
@group(0) @binding(2) var<storage, read> surface: array<u32>;
@group(0) @binding(3) var sandBed: texture_2d<f32>;
@group(0) @binding(4) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(5) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(6) var lutSampler: sampler;
@group(0) @binding(7) var sandSampler: sampler;
@group(0) @binding(8) var windField: texture_2d<f32>;
@group(0) @binding(9) var dugVolume: texture_3d<f32>;
@group(0) @binding(10) var<uniform> casters: Casters;
@group(0) @binding(11) var shadeVolume: texture_3d<f32>;
@group(0) @binding(12) var<uniform> treeShadeLens: TreeShadeLens;
@group(0) @binding(13) var treeShadeMap: texture_depth_2d_array;
@group(0) @binding(14) var treeShadeSampler: sampler_comparison;
@group(0) @binding(15) var<uniform> giantPrints: GiantPrints;
${GIANT_GROUND_WGSL}
@group(0) @binding(16) var meadowShadeMap: texture_depth_2d;
@group(0) @binding(17) var cloudShadeMap: texture_2d<f32>;
@group(0) @binding(18) var<storage, read> groundMap: array<u32>;

fn dugAt(p: vec3f) -> bool {
  if (frame.dug.w == 0.0) {
    return false;
  }
  let cell = vec3i(floor(p / ${DIG.cell})) - vec3i(frame.dug.xyz);
  if (any(cell < vec3i(0)) || any(cell >= vec3i(i32(frame.dug.w)))) {
    return false;
  }
  return textureLoad(dugVolume, cell, 0).r > 0.5;
}

${CUT_WGSL}
fn openedAt(surface: vec3f) -> bool {
  if (frame.dug.w == 0.0) {
    return false;
  }
  let cell = (surface + normalize(surface) * ${DIG.cell / 2}) / ${DIG.cell} - frame.dug.xyz;
  if (any(cell < vec3f(0.5)) || any(cell > vec3f(frame.dug.w - 0.5))) {
    return false;
  }
  return textureSampleLevel(dugVolume, sandSampler, cell / frame.dug.w, 0.0).r > 0.5;
}
`;

export function commonWgsl(plan: PlanetPlan): string {
  return `
${FRAME.wgsl}
${worldWgsl(plan.recipe)}
const SEED: u32 = ${plan.seed >>> 0}u;
${skyWgsl(plan)}
${AMBIENT_WGSL}
${ATMOSPHERE_MEDIA_WGSL}
${ATMOSPHERE_LOOKUP_WGSL}
${cubeSphereWgsl(plan.recipe.shape)}
`;
}
