import { DUAL_QUATERNION_SHARE } from '../../body/skinning.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { FOOTPRINT_SLOTS } from './terrain.wgsl.ts';

export function figureWgsl(seed: number, boneCount: number): string {
  return `
${commonWgsl(seed, FOOTPRINT_SLOTS)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LIT_SURFACE_WGSL}
const DUAL_QUATERNION_SHARE = ${DUAL_QUATERNION_SHARE};
@group(1) @binding(0) var<storage, read> bones: array<vec4f, ${boneCount * 2}>;

struct DualQuaternion {
  real: vec4f,
  dual: vec4f,
}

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

fn rotateBy(q: vec4f, v: vec3f) -> vec3f {
  let t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

fn translationOf(dq: DualQuaternion) -> vec3f {
  let r = dq.real;
  let d = dq.dual;
  return 2.0 * (d.xyz * r.w - r.xyz * d.w + cross(r.xyz, d.xyz));
}

struct VertexIn {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec4f,
  @location(3) joints: vec4u,
  @location(4) weights: vec4f,
}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) albedo: vec3f,
}

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let skin = blendBones(in.joints, in.weights);
  let bulging = rotateBy(skin.real, in.position) + translationOf(skin);
  var collapsing = vec3f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let bone = DualQuaternion(bones[in.joints[k] * 2u], bones[in.joints[k] * 2u + 1u]);
    collapsing += (rotateBy(bone.real, in.position) + translationOf(bone)) * in.weights[k];
  }
  let world = mix(collapsing, bulging, DUAL_QUATERNION_SHARE);
  let normal = rotateBy(skin.real, in.normal);
  let albedo = pow(in.color.rgb, vec3f(2.2));
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal, albedo);
}

@fragment
fn fragmentMain(in: VertexOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let n = normalize(select(-in.normal, in.normal, front));
  return vec4f(litSurface(in.world, n, in.albedo, 1.0), 1.0);
}
`;
}
