/** @central The giants' skin: white feathers and hide from two sheets of pictures, with a fine grain of its own up close, where the pictures are too coarse for a body this tall. Under the hill there is no sun, so there a giant is lit from above by the light of the hall it stands in. The farthest levels carry no pictures and are coloured from one shade per vertex. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { DUAL_QUATERNION_WGSL } from './figure-skin.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const GIANT_BONES = 216;
export const GIANT_COUNT = 4;
export const GIANT_DRAWS = GIANT_COUNT * 2;
export const GIANT_DRAW_FLOATS = 16;
export const GIANT_VERTEX_BYTES = 24;
export const GIANT_LOOK = {
  relief: 1.1,
  lift: 1.02,
  darkest: 0.02,
  shadeTint: [0.94, 1, 1.07],
  paleTint: [1.01, 1, 0.975],
  ownShadowFrom: 0.05,
  littleShadowFrom: 0.08,
  grainMetres: 0.22,
  grainDepth: 0.1,
  grainFadesFrom: 25,
  grainFadesTo: 70,
  hallFromBelow: 0.7,
  hallRim: 0.16,
} as const;

const f = (value: number): string => value.toFixed(4);
const tint = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export function giantWgsl(plan: PlanetPlan, tallest: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${DUAL_QUATERNION_WGSL}

struct GiantDraw {
  giant: f32,
  plain: f32,
  owned: vec2f,
  cut: vec4f,
  hall: vec4f,
  height: f32,
}

@group(1) @binding(0) var<storage, read> bones: array<DualQuaternion, ${GIANT_BONES * GIANT_COUNT}>;
@group(1) @binding(1) var<uniform> draws: array<GiantDraw, ${GIANT_DRAWS}>;
@group(1) @binding(2) var colour: texture_2d<f32>;
@group(1) @binding(3) var relief: texture_2d<f32>;
@group(1) @binding(4) var skinSampler: sampler;

struct SkinIn {
  @location(0) position: vec4f,
  @location(1) normalShade: vec4f,
  @location(2) uv: vec2f,
  @location(3) joints: vec4u,
  @location(4) weights: vec4f,
}

struct SkinOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) rest: vec3f,
  @location(4) shade: f32,
  @location(5) @interpolate(flat) which: u32,
}

fn boneBlend(joints: vec4u, weights: vec4f, first: u32) -> DualQuaternion {
  let pivot = bones[first + joints.x].real;
  var real = vec4f(0.0);
  var dual = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let bone = bones[first + joints[k]];
    let weight = weights[k] * select(1.0, -1.0, dot(bone.real, pivot) < 0.0);
    real += bone.real * weight;
    dual += bone.dual * weight;
  }
  let size = length(real);
  return DualQuaternion(real / size, dual / size);
}

@vertex
fn giantVertex(in: SkinIn, @builtin(instance_index) which: u32) -> SkinOut {
  let bone = boneBlend(in.joints, in.weights, u32(draws[which].giant) * ${GIANT_BONES}u);
  let rest = in.position.xyz * draws[which].height;
  let world = rotateBy(bone.real, rest) + translationOf(bone);
  return SkinOut(frame.viewProjection * vec4f(world, 1.0), world, rotateBy(bone.real, in.normalShade.xyz), in.uv, rest, in.normalShade.w, which);
}

fn bumped(world: vec3f, n: vec3f, uv: vec2f, bump: vec3f) -> vec3f {
  let across = dpdx(world);
  let down = dpdy(world);
  let uvAcross = dpdx(uv);
  let uvDown = dpdy(uv);
  let first = cross(down, n);
  let second = cross(n, across);
  let tangent = first * uvAcross.x + second * uvDown.x;
  let bitangent = first * uvAcross.y + second * uvDown.y;
  let size = max(max(dot(tangent, tangent), dot(bitangent, bitangent)), 1e-20);
  return normalize((tangent * bump.x - bitangent * bump.y) * inverseSqrt(size) * ${f(GIANT_LOOK.relief)} + n * bump.z);
}

fn plainColour(shade: f32) -> vec3f {
  return mix(${tint(GIANT_LOOK.shadeTint)}, ${tint(GIANT_LOOK.paleTint)}, shade) * shade;
}

fn hallLit(world: vec3f, n: vec3f, skin: vec3f, light: vec3f) -> vec3f {
  let fromAbove = 0.5 + 0.5 * dot(n, normalize(world));
  let edge = pow(1.0 - clamp(dot(n, normalize(frame.camera.xyz - world)), 0.0, 1.0), 3.0);
  return light * (skin * mix(${f(GIANT_LOOK.hallFromBelow)}, 1.0, fromAbove) + edge * ${f(GIANT_LOOK.hallRim)});
}

fn ownedPixel(pixel: vec2f) -> f32 {
  return fract(52.9829189 * fract(dot(floor(pixel), vec2f(0.06711056, 0.00583715))));
}

@fragment
fn giantFragment(in: SkinOut) -> @location(0) vec4f {
  let draw = draws[in.which];
  let bump = textureSample(relief, skinSampler, in.uv).xyz * 2.0 - 1.0;
  let picture = textureSample(colour, skinSampler, in.uv).rgb;
  let smoothNormal = normalize(in.normal);
  let n = select(bumped(in.world, smoothNormal, in.uv, bump), smoothNormal, draw.plain > 0.5);
  let owner = ownedPixel(in.clip.xy);
  if (owner < draw.owned.x || owner >= draw.owned.y || cutAway(in.world) || dot(draw.cut.xyz, in.world) + draw.cut.w < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let grown = sqrt(draw.height / ${f(tallest)});
  let nearness = 1.0 - smoothstep(${f(GIANT_LOOK.grainFadesFrom)}, ${f(GIANT_LOOK.grainFadesTo)}, distance(in.world, frame.camera.xyz) / grown);
  let grained = in.rest / (${f(GIANT_LOOK.grainMetres)} * grown);
  let grain = gradientNoise3(grained * vec3f(1.0, 0.25, 1.0), 151u) + 0.5 * gradientNoise3(grained / 0.31, 152u);
  let base = select(picture, plainColour(in.shade), draw.plain > 0.5) * ${f(GIANT_LOOK.lift)} + ${f(GIANT_LOOK.darkest)};
  let skin = base * (1.0 + grain * nearness * ${f(GIANT_LOOK.grainDepth)});
  if (draw.hall.w > 0.0) {
    return vec4f(hallLit(in.world, n, skin, draw.hall.rgb), 1.0);
  }
  let isGreat = draw.height > ${f(tallest / 2)};
  largeShadowStartsAt = select(0.0, ${f(GIANT_LOOK.ownShadowFrom)} * draw.height, isGreat);
  smallShadowStartsAt = select(${f(GIANT_LOOK.littleShadowFrom)} * draw.height, 0.0, isGreat);
  return vec4f(litSurface(in.world, n, skin, 1.0), 1.0);
}
`;
}
