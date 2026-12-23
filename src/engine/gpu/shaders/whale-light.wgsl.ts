/** @central What the skin and the gas of a space whale share: its pose, its bones, its hues, and the light that reaches it. Four lights fall on it: the sun through the planet's air and shadow, sunlight thrown back by Saturn's day side, the fire around the black hole, and faint starlight from everywhere. */
import { TO_BLACK_HOLE } from '../../world/black-hole.ts';
import { TO_SATURN } from '../../world/saturn.ts';
import { NEBULA, WHALES } from '../../world/space-whale.ts';
import { SPINE_BONES, WHALE_BONES } from '../../world/whale-rig.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { DUAL_QUATERNION_WGSL } from './figure-skin.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export function whaleLightWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${DUAL_QUATERNION_WGSL}
struct Whale {
  place: vec4f,
  heading: vec4f,
  back: vec4f,
  own: vec4f,
}

@group(1) @binding(0) var<uniform> whales: array<Whale, ${WHALES.length}>;
@group(1) @binding(1) var billows: texture_3d<f32>;
@group(1) @binding(2) var wisps: texture_3d<f32>;
@group(1) @binding(3) var gasSampler: sampler;
@group(1) @binding(4) var<storage, read> whaleBones: array<DualQuaternion, ${WHALES.length * WHALE_BONES}>;

const WHALE_TO_SATURN = ${vec3(TO_SATURN)};
const WHALE_TO_HOLE = ${vec3(TO_BLACK_HOLE)};
const SATURN_LIGHT = vec3f(1.0, 0.82, 0.58);
const HOLE_LIGHT = vec3f(1.0, 0.5, 0.18);
const STARLIGHT = vec3f(0.05, 0.09, 0.15);

struct Hues {
  deep: vec3f,
  main: vec3f,
  bright: vec3f,
}

fn huesOf(tint: f32) -> Hues {
  return Hues(
    mix(vec3f(0.01, 0.12, 0.2), vec3f(0.06, 0.05, 0.24), tint),
    mix(vec3f(0.02, 0.36, 0.5), vec3f(0.08, 0.2, 0.8), tint),
    mix(vec3f(0.4, 0.74, 0.5), vec3f(0.75, 0.42, 1.0), tint),
  );
}

fn spineOffset(which: u32, z: f32) -> vec2f {
  let along = clamp((0.5 - z) * ${f(SPINE_BONES - 1)}, 0.0, ${f(SPINE_BONES - 1.001)});
  let joint = u32(along);
  return mix(spineJoint(which, joint), spineJoint(which, joint + 1u), fract(along));
}

fn spineJoint(which: u32, joint: u32) -> vec2f {
  let bone = whaleBones[which * ${WHALE_BONES}u + joint];
  let rest = vec3f(0.0, 0.0, 0.5 - f32(joint) / ${f(SPINE_BONES - 1)});
  return (rotateBy(bone.real, rest) + translationOf(bone)).xy;
}

struct SpaceLight {
  sun: vec3f,
  saturn: vec3f,
  hole: vec3f,
}

fn spaceLightAt(world: vec3f) -> SpaceLight {
  let daySide = 0.5 - 0.5 * dot(WHALE_TO_SATURN, frame.sun.xyz);
  let planet = max(raySphere(world, WHALE_TO_SATURN, PLANET_RADIUS).x, 0.0);
  let saturnSeen = select(1.0, 0.0, planet > 0.0 && planet < 1e8);
  return SpaceLight(
    sunLightAt(world, frame.sun.xyz, frame.sun.w),
    SATURN_LIGHT * frame.sun.w * daySide * saturnSeen * ${f(NEBULA.saturnShine)},
    HOLE_LIGHT * ${f(NEBULA.holeShine)},
  );
}

fn towardLight(n: vec3f, light: vec3f) -> f32 {
  return clamp(0.8 * dot(n, light) + 0.2, 0.0, 1.0);
}
`;
}
