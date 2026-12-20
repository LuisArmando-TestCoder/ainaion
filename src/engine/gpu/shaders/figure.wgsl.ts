import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { FOOTPRINT_SLOTS } from './terrain.wgsl.ts';

export function figureWgsl(seed: number): string {
  return `
${commonWgsl(seed, FOOTPRINT_SLOTS)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
@group(1) @binding(0) var<storage, read> segments: array<vec4f>;

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
}

@vertex
fn vertexMain(@location(0) local: vec4f, @builtin(instance_index) instance: u32) -> VertexOut {
  let start = segments[instance * 2u];
  let finish = segments[instance * 2u + 1u];
  let end = finish.xyz;
  let span = end - start.xyz;
  let axis = select(normalize(start.xyz), normalize(span), length(span) > 1e-4);
  let helper = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(axis.x) > 0.9);
  let side = normalize(cross(axis, helper));
  let front = cross(side, axis);
  let normal = side * local.x + axis * local.y + front * local.z;
  let world = mix(start.xyz, end, local.w) + normal * mix(start.w, finish.w, local.w);
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal);
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let n = normalize(in.normal);
  let view = normalize(frame.camera.xyz - in.world);
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let shadow = terrainShadow(in.world + n * 0.02, sun);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * shadow;
  let albedo = vec3f(0.035, 0.033, 0.034);
  let diffuse = albedo * (sunLight * max(dot(n, sun), 0.0) + skyAmbient(up, sun) * (0.6 + 0.4 * dot(n, up)));
  let rim = pow(1.0 - max(dot(n, view), 0.0), 4.0) * 0.06 * (sunLight + skyAmbient(up, sun));
  let gloss = pow(max(dot(n, normalize(sun + view)), 0.0), 40.0) * 0.12 * sunLight;
  return vec4f(diffuse + rim + gloss, 1.0);
}
`;
}
