/** @central Paints the flying lens: a glass between two bowls, the brass ring that holds it, and a thin ring of light that turns about it, so that it is found again wherever it was left. Its shape is traced within the square that faces the eye, in a few steps the code fixes, and takes the light of whatever place it hangs in. The glass throws back the sky at its edge and carries a little of the ring's light within. */
import { FLOATING_LIGHT_WGSL } from '../../techniques/index.ts';
import { FLYING_LENS_BODY } from '../../world/flying-lens-row.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const FLYING_LENS_LOOK = {
  brass: [0.72, 0.42, 0.1],
  glass: [0.02, 0.05, 0.06],
  light: [0.5, 2.9, 2.7],
  within: 0.12,
  steps: 28,
  touches: 0.0008,
} as const;

const L = FLYING_LENS_LOOK;
const B = FLYING_LENS_BODY;
const f = (value: number): string => value.toFixed(5);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

export function flyingLensWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${FLOATING_LIGHT_WGSL}
struct Placed {
  at: vec4f,
  looks: vec4f,
}

@group(1) @binding(0) var<uniform> placed: Placed;

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
}

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> VertexOut {
  let toEye = normalize(frame.camera.xyz - placed.at.xyz);
  let world = placed.at.xyz + facingEye(toEye, normalize(placed.at.xyz), FACING_CORNERS[index]) * placed.at.w * 1.1;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world);
}

fn hoopAway(p: vec3f, axis: vec3f, radius: f32, thick: f32) -> f32 {
  let along = dot(p, axis);
  return length(vec2f(length(p - axis * along) - radius, along)) - thick;
}

fn lightAxis() -> vec3f {
  let up = normalize(placed.at.xyz);
  let looks = normalize(placed.looks.xyz);
  let aside = normalize(cross(looks, up) + vec3f(1e-6));
  let turn = frame.camera.w * ${f(B.light.turnsPerSecond * 2 * Math.PI)};
  return normalize(looks * 0.6 + (aside * cos(turn) + cross(aside, looks) * sin(turn)) * 0.8);
}

fn partsAway(p: vec3f, looks: vec3f, axis: vec3f) -> vec3f {
  let bowls = max(length(p - looks * ${f(B.glass.apart)}), length(p + looks * ${f(B.glass.apart)})) - ${f(B.glass.curve)};
  return vec3f(bowls, hoopAway(p, looks, ${f(B.ring.radius)}, ${f(B.ring.thick)}), hoopAway(p, axis, ${f(B.light.radius)}, ${f(B.light.thick)}));
}

fn nearestOf(parts: vec3f) -> f32 {
  return min(parts.x, min(parts.y, parts.z));
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let ray = normalize(in.world - frame.camera.xyz);
  let spread = length(fwidth(ray));
  let looks = normalize(placed.looks.xyz);
  let axis = lightAxis();
  let start = frame.camera.xyz - placed.at.xyz;
  var along = max(length(start) - placed.at.w * 1.2, 0.0);
  var parts = vec3f(1.0);
  for (var step = 0; step < ${L.steps}; step++) {
    parts = partsAway(start + ray * along, looks, axis);
    if (nearestOf(parts) < ${f(L.touches)}) {
      break;
    }
    along += nearestOf(parts);
  }
  let blur = max(length(start) * spread * 0.7, ${f(L.touches)});
  if (nearestOf(parts) > blur * 2.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let p = start + ray * along;
  let world = placed.at.xyz + p;
  let sun = frame.sun.xyz;
  if (parts.z <= min(parts.x, parts.y)) {
    return vec4f(${rgb(L.light)}, 1.0);
  }
  if (parts.y <= parts.x) {
    let n = normalize(p - normalize(p - looks * dot(p, looks)) * ${f(B.ring.radius)});
    let mirrored = skyAmbient(reflect(ray, n), sun);
    return vec4f(litSurface(world, n, ${rgb(L.brass)}, 1.0) + mirrored * ${rgb(L.brass)} * 0.5 + ${rgb(L.light)} * 0.02, 1.0);
  }
  let side = select(-1.0, 1.0, dot(p, looks) > 0.0);
  let n = normalize(p + looks * side * ${f(B.glass.apart)});
  let facing = max(dot(n, -ray), 0.0);
  let thrown = 0.05 + 0.95 * pow(max(1.0 - facing, 0.0), 5.0);
  let behind = skyAmbient(refract(ray, n, 0.67), sun);
  let edge = length(p - looks * dot(p, looks)) / ${f(B.ring.radius)};
  let glow = ${rgb(L.light)} * ${f(L.within)} * edge * edge;
  let gleam = pow(max(dot(reflect(ray, n), sun), 0.0), 220.0) * sunLightAt(world, sun, frame.sun.w);
  return vec4f(${rgb(L.glass)} + behind * 0.55 * (1.0 - thrown) + skyAmbient(reflect(ray, n), sun) * thrown + glow + gleam, 1.0);
}
`;
}
