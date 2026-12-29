import { DUAL_QUATERNION_SHARE } from '../../body/skinning.ts';

export const DUAL_QUATERNION_WGSL = `
struct DualQuaternion {
  real: vec4f,
  dual: vec4f,
}


fn translationOf(dq: DualQuaternion) -> vec3f {
  let r = dq.real;
  let d = dq.dual;
  return 2.0 * (d.xyz * r.w - r.xyz * d.w + cross(r.xyz, d.xyz));
}
`;

export function figureSkinWgsl(boneCount: number, copies = 1): string {
  return `
const DUAL_QUATERNION_SHARE = ${DUAL_QUATERNION_SHARE};
${DUAL_QUATERNION_WGSL}
@group(1) @binding(0) var<storage, read> bones: array<vec4f, ${boneCount * 2 * copies}>;

fn blendBones(joints: vec4u, weights: vec4f) -> DualQuaternion {
  let pivot = bones[joints.x * 2u];
  var real = vec4f(0.0);
  var dual = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let q = bones[joints[k] * 2u];
    let w = weights[k] * select(1.0, -1.0, dot(q, pivot) < 0.0);
    real += q * w;
    dual += bones[joints[k] * 2u + 1u] * w;
  }
  let norm = length(real);
  return DualQuaternion(real / norm, dual / norm);
}

struct VertexIn {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec4f,
  @location(3) joints: vec4u,
  @location(4) weights: vec4f,
}

struct Skinned {
  world: vec3f,
  normal: vec3f,
}

fn skinned(in: VertexIn) -> Skinned {
  return skinnedAs(in, 0u);
}

fn skinnedAs(in: VertexIn, copy: u32) -> Skinned {
  let joints = in.joints + copy * ${boneCount}u;
  let skin = blendBones(joints, in.weights);
  let bulging = turnedBy(skin.real, in.position) + translationOf(skin);
  var collapsing = vec3f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let bone = DualQuaternion(bones[joints[k] * 2u], bones[joints[k] * 2u + 1u]);
    collapsing += (turnedBy(bone.real, in.position) + translationOf(bone)) * in.weights[k];
  }
  return Skinned(mix(collapsing, bulging, DUAL_QUATERNION_SHARE), normalize(turnedBy(skin.real, in.normal)));
}
`;
}

export const BONE_BLEND_WGSL = `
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
`;
