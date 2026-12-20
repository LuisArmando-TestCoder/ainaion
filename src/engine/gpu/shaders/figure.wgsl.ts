import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { FOOTPRINT_SLOTS } from './terrain.wgsl.ts';

export function figureWgsl(seed: number, boneCount: number): string {
  return `
${commonWgsl(seed, FOOTPRINT_SLOTS)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
@group(1) @binding(0) var<storage, read> bones: array<mat4x4f, ${boneCount}>;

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
  let skin = bones[in.joints.x] * in.weights.x + bones[in.joints.y] * in.weights.y + bones[in.joints.z] * in.weights.z + bones[in.joints.w] * in.weights.w;
  let world = (skin * vec4f(in.position, 1.0)).xyz;
  let normal = (skin * vec4f(in.normal, 0.0)).xyz;
  let albedo = pow(in.color.rgb, vec3f(2.2));
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal, albedo);
}

@fragment
fn fragmentMain(in: VertexOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let n = normalize(select(-in.normal, in.normal, front));
  let view = normalize(frame.camera.xyz - in.world);
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let shadow = terrainShadow(in.world + n * 0.02, sun);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * shadow;
  let wrap = clamp((dot(n, sun) + 0.25) / 1.25, 0.0, 1.0);
  let diffuse = in.albedo * (sunLight * wrap + skyAmbient(up, sun) * (0.6 + 0.4 * dot(n, up)));
  let rim = pow(1.0 - max(dot(n, view), 0.0), 4.0) * 0.08 * (sunLight + skyAmbient(up, sun));
  let gloss = pow(max(dot(n, normalize(sun + view)), 0.0), 40.0) * 0.1 * sunLight;
  return vec4f(diffuse + rim + gloss, 1.0);
}
`;
}
