import { commonWgsl } from './common.wgsl.ts';

export function figureWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> segments: array<vec4f>;

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
}

@vertex
fn vertexMain(@location(0) local: vec4f, @builtin(instance_index) instance: u32) -> VertexOut {
  let start = segments[instance * 2u];
  let to = segments[instance * 2u + 1u].xyz;
  let span = to - start.xyz;
  let axis = select(vec3f(0.0, 1.0, 0.0), normalize(span), length(span) > 1e-4);
  let helper = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(axis.x) > 0.9);
  let side = normalize(cross(axis, helper));
  let front = cross(side, axis);
  let normal = side * local.x + axis * local.y + front * local.z;
  let world = mix(start.xyz, to, local.w) + normal * start.w;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal);
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let normal = normalize(in.normal);
  let view = normalize(frame.camera.xyz - in.world);
  let sun = frame.sun.xyz;
  let albedo = vec3f(0.045, 0.043, 0.042);
  let lit = max(dot(normal, sun), 0.0) * frame.walker.w;
  let rim = pow(1.0 - max(dot(normal, view), 0.0), 4.0) * 0.08 * (0.3 + 0.7 * frame.walker.w);
  let gloss = pow(max(dot(normal, normalize(sun + view)), 0.0), 40.0) * 0.25 * frame.walker.w;
  let bounce = albedo * 0.12 * max(-normal.y, 0.0);
  let color = albedo * (0.02 + SUN_COLOR * frame.sun.w * lit) + bounce + SUN_COLOR * (rim + gloss);
  let fade = horizonFade(length(frame.camera.xyz - in.world));
  return vec4f(tonemap(color * fade) + grain(in.clip.xy, frame.screen.z), 1.0);
}
`;
}
