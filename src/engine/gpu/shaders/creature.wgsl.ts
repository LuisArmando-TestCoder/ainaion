import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const CREATURE_GROUND_SHADE = { depth: 0.12, darkest: 0.45 };

export function creatureWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}

struct Capsule {
  tail: vec4f,
  tip: vec4f,
  tailColor: vec4f,
  tipColor: vec4f,
  cut: vec4f,
}

@group(1) @binding(0) var<storage, read> capsules: array<Capsule>;

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) albedo: vec3f,
  @location(3) @interpolate(flat) glow: f32,
  @location(4) @interpolate(flat) cut: vec4f,
}

fn capsuleBasis(axis: vec3f) -> mat3x3f {
  let along = select(vec3f(0.0, 1.0, 0.0), normalize(axis), length(axis) > 1e-5);
  let helper = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(along.x) > 0.9);
  let side = normalize(cross(helper, along));
  return mat3x3f(side, along, cross(side, along));
}

@vertex
fn vertexMain(@location(0) sphere: vec4f, @builtin(instance_index) index: u32) -> VertexOut {
  let capsule = capsules[index];
  let upper = sphere.w > 0.5;
  let centre = select(capsule.tail.xyz, capsule.tip.xyz, upper);
  let radius = select(capsule.tail.w, capsule.tip.w, upper);
  let normal = capsuleBasis(capsule.tip.xyz - capsule.tail.xyz) * sphere.xyz;
  let world = centre + normal * radius;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal, pow(max(select(capsule.tailColor.rgb, capsule.tipColor.rgb, upper), vec3f(0.0)), vec3f(2.2)), capsule.tailColor.w, capsule.cut);
}

fn groundShade(world: vec3f) -> f32 {
  let height = length(world) - PLANET_RADIUS - terrainHeight(normalize(world));
  return mix(${CREATURE_GROUND_SHADE.darkest}, 1.0, smoothstep(0.0, ${CREATURE_GROUND_SHADE.depth}, height));
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let occlusion = groundShade(in.world);
  if (dot(in.world, in.cut.xyz) + in.cut.w < 0.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return vec4f(litSurface(in.world, normalize(in.normal), in.albedo * occlusion, occlusion) + in.albedo * in.glow, 1.0);
}
`;
}
