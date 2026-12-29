/** @central What the skin and the gas of a space whale share: its pose, its bones and its hues, under the lights of space-light.wgsl.ts. */
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { WHALES } from '../../world/space-whale.ts';
import { SPINE_BONES, WHALE_BONES } from '../../world/whale-rig.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { DUAL_QUATERNION_WGSL } from './figure-skin.wgsl.ts';
import { spaceLightWgsl } from './space-light.wgsl.ts';
import { f } from './wgsl-values.ts';

export function whaleLightWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${TURNED_BY_WGSL}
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

${spaceLightWgsl()}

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

fn heldBy(which: u32, joints: vec4u, weights: vec4f) -> DualQuaternion {
  let first = which * ${WHALE_BONES}u;
  let pivot = whaleBones[first + joints.x].real;
  var real = vec4f(0.0);
  var dual = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let bone = whaleBones[first + joints[k]];
    let share = weights[k] * select(1.0, -1.0, dot(bone.real, pivot) < 0.0);
    real += bone.real * share;
    dual += bone.dual * share;
  }
  let size = length(real);
  return DualQuaternion(real / size, dual / size);
}

fn spineOffset(which: u32, z: f32) -> vec2f {
  let along = clamp((0.5 - z) * ${f(SPINE_BONES - 1)}, 0.0, ${f(SPINE_BONES - 1.001)});
  let joint = u32(along);
  return mix(spineJoint(which, joint), spineJoint(which, joint + 1u), fract(along));
}

fn spineJoint(which: u32, joint: u32) -> vec2f {
  let bone = whaleBones[which * ${WHALE_BONES}u + joint];
  let rest = vec3f(0.0, 0.0, 0.5 - f32(joint) / ${f(SPINE_BONES - 1)});
  return (turnedBy(bone.real, rest) + translationOf(bone)).xy;
}
`;
}
