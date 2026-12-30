/** @central The giants' skin: white feathers and hide from two sheets of pictures, and, where the pictures are too coarse for a body this tall, the bands of two materials (techniques/material-grammar.wgsl.ts): feather on whatever its bones make a feather, hide on the rest, each finer the closer the lens comes. It takes the light of the place it stands in, the open sky or the great hall (body-light.wgsl.ts). Under the hill there is no sun, so there a giant is lit from above by the light of the hall it stands in. Where its coat is thick, down stands off the hide in shells close to the eyes, each a slice through the same strands. The farthest levels carry no pictures and are coloured from one shade per vertex. */
import { GIANT_COAT_WGSL } from '../../world/giant-coat.ts';
import { FEATHER_GRAMMAR, grammarWgsl, HIDE_GRAMMAR, MATERIAL_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { boneThreadsWgsl } from '../bone-threads.ts';
import { BODY_LIGHT_WGSL } from './body-light.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { BONE_BLEND_WGSL, DUAL_QUATERNION_WGSL } from './figure-skin.wgsl.ts';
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
  bareFadesFrom: 25,
  bareFadesTo: 70,
  hallFromBelow: 0.7,
  hallRim: 0.16,
  bareTint: [0.84, 0.85, 0.9],
  furrowTint: [0.9, 1, 1.18],
} as const;
export const GIANT_DOWN = {
  shells: 9,
  metres: 0.34,
  strandMetres: 0.042,
  lies: [-0.55, -0.35, 0],
  sways: 0.05,
  swaySeconds: 2.6,
  shortest: 0.35,
  rootShade: 0.5,
  tipShine: 1.1,
  fadesFrom: 28,
  fadesTo: 55,
} as const;

const f = (value: number): string => value.toFixed(4);
const tint = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export const GIANT_DRAW_WGSL = `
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

fn giantBone(joints: vec4u, weights: vec4f, which: u32) -> DualQuaternion {
  return boneBlend(joints, weights, u32(draws[which].giant) * ${GIANT_BONES}u);
}

fn giantStands(position: vec3f, joints: vec4u, weights: vec4f, which: u32) -> vec3f {
  let bone = giantBone(joints, weights, which);
  return turnedBy(bone.real, position * draws[which].height) + translationOf(bone);
}
`;

export function giantWgsl(plan: PlanetPlan, tallest: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${BODY_LIGHT_WGSL}
${DUAL_QUATERNION_WGSL}
${BONE_BLEND_WGSL}
${GIANT_COAT_WGSL}
${GIANT_DRAW_WGSL}@group(1) @binding(2) var colour: texture_2d<f32>;
@group(1) @binding(3) var relief: texture_2d<f32>;
@group(1) @binding(4) var skinSampler: sampler;
@group(1) @binding(5) var grit: texture_3d<f32>;
@group(1) @binding(6) var gritSampler: sampler;
@group(1) @binding(7) var<uniform> boneThreads: BoneThreadTable;
${boneThreadsWgsl(GIANT_BONES)}
${MATERIAL_WGSL}
${grammarWgsl('featherGrown', FEATHER_GRAMMAR)}
${grammarWgsl('hideGrown', HIDE_GRAMMAR)}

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
  @location(6) threads: vec3f,
  @location(7) fromLens: vec3f,
}

@vertex
fn giantVertex(in: SkinIn, @builtin(instance_index) which: u32) -> SkinOut {
  let bone = giantBone(in.joints, in.weights, which);
  let rest = in.position.xyz * draws[which].height;
  let world = giantStands(in.position.xyz, in.joints, in.weights, which);
  return SkinOut(frame.viewProjection * vec4f(world, 1.0), world, turnedBy(bone.real, in.normalShade.xyz), in.uv, rest, in.normalShade.w, which, threadsAt(rest, draws[which].height, in.joints, in.weights), world - frame.camera.xyz);
}

struct DownOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) rest: vec3f,
  @location(4) @interpolate(flat) layer: vec2u,
  @location(5) ofHide: f32,
}

fn downShown(world: vec3f) -> f32 {
  return 1.0 - smoothstep(${f(GIANT_DOWN.fadesFrom)}, ${f(GIANT_DOWN.fadesTo)}, distance(world, frame.camera.xyz));
}

@vertex
fn giantDownVertex(in: SkinIn, @builtin(instance_index) instance: u32) -> DownOut {
  let which = instance / ${GIANT_DOWN.shells}u;
  let shell = instance % ${GIANT_DOWN.shells}u;
  let bone = boneBlend(in.joints, in.weights, u32(draws[which].giant) * ${GIANT_BONES}u);
  let rest = in.position.xyz * draws[which].height;
  let skin = turnedBy(bone.real, rest) + translationOf(bone);
  let height = (f32(shell) + 1.0) / ${f(GIANT_DOWN.shells)};
  let beat = frame.camera.w * ${f((2 * Math.PI) / GIANT_DOWN.swaySeconds)} + dot(rest, vec3f(0.35, 0.2, 0.3));
  let lies = ${tint(GIANT_DOWN.lies)} + ${f(GIANT_DOWN.sways)} * vec3f(sin(beat), 0.0, cos(beat * 0.8));
  let grows = in.normalShade.xyz * height + lies * height * height;
  let shown = downShown(skin);
  let world = skin + turnedBy(bone.real, grows) * ${f(GIANT_DOWN.metres)} * shown;
  let placed = frame.viewProjection * vec4f(world, 1.0);
  return DownOut(select(vec4f(0.0, 0.0, -1.0, 1.0), placed, shown > 0.0), world, turnedBy(bone.real, in.normalShade.xyz), in.uv, rest, vec2u(which, shell), 1.0 - threadedShare(in.joints, in.weights));
}

fn bumped(across: vec3f, down: vec3f, n: vec3f, uv: vec2f, bump: vec3f) -> vec3f {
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

fn surfaceGrown(spot: Spot, threads: Threads, feathered: f32) -> vec3f {
  var grown = vec3f(0.0);
  if (feathered > 0.0) {
    grown += feathered * featherGrown(spot, threads);
  }
  if (feathered < 1.0) {
    grown += (1.0 - feathered) * hideGrown(spot, threads);
  }
  return grown;
}

@fragment
fn giantFragment(in: SkinOut) -> @location(0) vec4f {
  let draw = draws[in.which];
  let across = dpdx(in.fromLens);
  let down = dpdy(in.fromLens);
  let size = sqrt(draw.height / ${f(tallest)});
  let spot = Spot(in.rest / size, dpdx(in.rest) / size, dpdy(in.rest) / size);
  let goes = vec4f(dpdx(in.threads.xy), dpdy(in.threads.xy)) / size;
  let threads = Threads(in.threads.x / size, in.threads.y / size, goes.xz, goes.yw);
  let bump = textureSample(relief, skinSampler, in.uv).xyz * 2.0 - 1.0;
  let picture = textureSample(colour, skinSampler, in.uv).rgb;
  let smoothNormal = normalize(in.normal);
  let broad = select(bumped(across, down, smoothNormal, in.uv, bump), smoothNormal, draw.plain > 0.5);
  let owner = ownedPixel(in.clip.xy);
  if (owner < draw.owned.x || owner >= draw.owned.y || cutAway(in.world) || dot(draw.cut.xyz, in.world) + draw.cut.w < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let grown = surfaceGrown(spot, threads, in.threads.z);
  let n = tippedBy(grown.yz * size, broad, across, down);
  let nearness = 1.0 - smoothstep(${f(GIANT_LOOK.bareFadesFrom)}, ${f(GIANT_LOOK.bareFadesTo)}, distance(in.world, frame.camera.xyz) / size);
  let base = select(picture, plainColour(in.shade), draw.plain > 0.5) * ${f(GIANT_LOOK.lift)} + ${f(GIANT_LOOK.darkest)};
  let bare = mix(${tint(GIANT_LOOK.bareTint)}, vec3f(1.0), max(coatAt(in.rest / draw.height), 1.0 - nearness));
  let skin = base * bare * pow(vec3f(max(1.0 + grown.x, 0.0)), ${tint(GIANT_LOOK.furrowTint)});
  if (draw.hall.w > 0.0) {
    return vec4f(hallLit(in.world, n, skin, draw.hall.rgb), 1.0);
  }
  let isGreat = draw.height > ${f(tallest / 2)};
  largeShadowStartsAt = select(0.0, ${f(GIANT_LOOK.ownShadowFrom)} * draw.height, isGreat);
  smallShadowStartsAt = select(${f(GIANT_LOOK.littleShadowFrom)} * draw.height, 0.0, isGreat);
  return vec4f(litWhereItStands(in.world, n, skin, owner), 1.0);
}

@fragment
fn giantDownFragment(in: DownOut) -> @location(0) vec4f {
  let draw = draws[in.layer.x];
  let height = (f32(in.layer.y) + 1.0) / ${f(GIANT_DOWN.shells)};
  let picture = textureSample(colour, skinSampler, in.uv).rgb;
  let across = in.rest / ${f(GIANT_DOWN.strandMetres)};
  let cell = floor(across);
  let off = fract(across) - 0.5;
  let seed = hash3(vec3i(cell), 178u);
  let tall = mix(${f(GIANT_DOWN.shortest)}, 1.0, f32(seed & 1023u) / 1023.0) * coatAt(in.rest / draw.height) * in.ofHide * downShown(in.world);
  let owner = ownedPixel(in.clip.xy);
  if (height > tall * (1.0 - 1.1 * dot(off, off)) || owner < draw.owned.x || owner >= draw.owned.y || cutAway(in.world) || dot(draw.cut.xyz, in.world) + draw.cut.w < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  largeShadowStartsAt = ${f(GIANT_LOOK.ownShadowFrom)} * draw.height;
  smallShadowStartsAt = 0.0;
  let down = (picture * ${f(GIANT_LOOK.lift)} + ${f(GIANT_LOOK.darkest)}) * mix(${f(GIANT_DOWN.rootShade)}, ${f(GIANT_DOWN.tipShine)}, height);
  return vec4f(litWhereItStands(in.world, normalize(in.normal), down, owner), 1.0);
}
`;
}
