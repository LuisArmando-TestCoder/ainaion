import { CUT_WGSL } from './cut.wgsl.ts';
import { NIGHT_SKY } from '../../world/atmosphere.ts';
import { SKY_LIGHT } from '../../world/sky-light.ts';
import { TO_SATURN } from '../../world/saturn.ts';
import { DIG } from '../../world/dug-volume.ts';
import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { FRAME } from '../frame-layout.ts';
import { CUBE_SPHERE_WGSL } from './terrain-field.wgsl.ts';
import { CASTER_STRUCT_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE } from './passing-shade-look.ts';
import { RAY_SPHERE_WGSL } from './ray-sphere.wgsl.ts';
import { TREE_SHADE_LENS } from './tree-shade.wgsl.ts';
import { vec3 } from './wgsl-values.ts';
import { ATMOSPHERE_LOOKUP_WGSL, ATMOSPHERE_MEDIA_WGSL } from './atmosphere.wgsl.ts';

export const SKY_WGSL = `
const SUN_COLOR = vec3f(1.0, 0.96, 0.9);
const NIGHT_LIGHT = vec3f(${NIGHT_SKY.ambient.map((channel) => channel.toFixed(4)).join(', ')});
const PI = 3.14159265;

${RAY_SPHERE_WGSL}
fn henyeyGreenstein(cosine: f32, g: f32) -> f32 {
  let g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * cosine, 1.5));
}
`;

const AMBIENT_WGSL = `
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
${TREE_SHADE_LENS.wgsl}${CASTER_STRUCT_WGSL}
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
@group(0) @binding(15) var meadowShadeMap: texture_depth_2d;
@group(0) @binding(16) var cloudShadeMap: texture_2d<f32>;

override CASTS: bool = false;

fn clipOf(world: vec3f) -> vec4f {
  let away = world - frame.meadowShade.xyz;
  let fromSun = vec4f(vec2f(dot(away, frame.sunRight.xyz), dot(away, frame.sunOver.xyz)) / ${PASSING_SHADE.meadow.reach.toFixed(3)}, 0.5 + dot(away, frame.sun.xyz) / ${(2 * PASSING_SHADE.meadow.deep).toFixed(3)}, 1.0);
  return select(frame.viewProjection * vec4f(world, 1.0), fromSun, CASTS);
}

fn castsNowhere(root: vec3f) -> bool {
  return CASTS && distance(root, frame.meadowShade.xyz) > ${(PASSING_SHADE.meadow.reach * Math.SQRT2 + 2).toFixed(3)};
}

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

export function commonWgsl(seed: number): string {
  return `
${FRAME.wgsl}
${WORLD_WGSL}
const SEED: u32 = ${seed >>> 0}u;
${SKY_WGSL}
${AMBIENT_WGSL}
${ATMOSPHERE_MEDIA_WGSL}
${ATMOSPHERE_LOOKUP_WGSL}
${CUBE_SPHERE_WGSL}
`;
}
