/** @central The Wendigo's skin: bones as dual quaternions, one run per copy so it can stand on both sides of a portal, its own colour and relief textures, and brea that still clings to it while it rises. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { DUAL_QUATERNION_WGSL } from './figure-skin.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const WENDIGO_BONES = 65;
export const WENDIGO_COPIES = 2;
export const WENDIGO_LOOK = { relief: 1.3, coatRunsMetres: 0.55, tallest: 3, lift: 1.25 } as const;

const f = (value: number): string => value.toFixed(3);

export function wendigoWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${DUAL_QUATERNION_WGSL}

struct Copy {
  clip: vec4f,
  look: vec4f,
}

@group(1) @binding(0) var<storage, read> bones: array<DualQuaternion, ${WENDIGO_BONES * WENDIGO_COPIES}>;
@group(1) @binding(1) var<uniform> copies: array<Copy, ${WENDIGO_COPIES}>;
@group(1) @binding(2) var colour: texture_2d<f32>;
@group(1) @binding(3) var relief: texture_2d<f32>;
@group(1) @binding(4) var skinSampler: sampler;

struct SkinIn {
  @location(0) position: vec3f,
  @location(1) normal: vec4f,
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
  @location(4) @interpolate(flat) which: u32,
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
fn wendigoVertex(in: SkinIn, @builtin(instance_index) which: u32) -> SkinOut {
  let bone = boneBlend(in.joints, in.weights, which * ${WENDIGO_BONES}u);
  let world = rotateBy(bone.real, in.position) + translationOf(bone);
  return SkinOut(frame.viewProjection * vec4f(world, 1.0), world, rotateBy(bone.real, in.normal.xyz), in.uv, in.position, which);
}

fn bumped(world: vec3f, n: vec3f, uv: vec2f) -> vec3f {
  let across = dpdx(world);
  let down = dpdy(world);
  let uvAcross = dpdx(uv);
  let uvDown = dpdy(uv);
  let first = cross(down, n);
  let second = cross(n, across);
  let tangent = first * uvAcross.x + second * uvDown.x;
  let bitangent = first * uvAcross.y + second * uvDown.y;
  let size = max(max(dot(tangent, tangent), dot(bitangent, bitangent)), 1e-12);
  let bump = textureSample(relief, skinSampler, uv).xyz * 2.0 - 1.0;
  return normalize((tangent * bump.x - bitangent * bump.y) * inverseSqrt(size) * ${f(WENDIGO_LOOK.relief)} + n * bump.z);
}

@fragment
fn wendigoFragment(in: SkinOut) -> @location(0) vec4f {
  let copy = copies[in.which];
  let n = bumped(in.world, normalize(in.normal), in.uv);
  let base = textureSample(colour, skinSampler, in.uv).rgb * ${f(WENDIGO_LOOK.lift)};
  if (dot(in.world, copy.clip.xyz) + copy.clip.w < 0.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let running = gradientNoise3(in.rest * vec3f(9.0, 2.2, 9.0), 131u) * ${f(WENDIGO_LOOK.coatRunsMetres)};
  let coatedTo = copy.look.x * (${f(WENDIGO_LOOK.tallest)} + ${f(2 * WENDIGO_LOOK.coatRunsMetres)}) - ${f(WENDIGO_LOOK.coatRunsMetres)};
  let coat = smoothstep(-0.03, 0.03, coatedTo + running - in.rest.y);
  return vec4f(litSurface(in.world, n, base, 1.0) * (1.0 - coat), 1.0);
}
`;
}
