/** @central The two halves of the sun rays below a whale. `whaleShadeWgsl` draws the swimming body as the sun sees it, one small picture per whale. SUN_RAYS_WGSL walks a view ray through each whale's beam, adds light where the picture is empty, and takes some away where the body stands before the sun. The blur grows with the distance from the whale, as the sun is not a point. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { SUN_RAYS as R } from '../../world/sun-rays.ts';
import { WHALES } from '../../world/space-whale.ts';
import { f, vec3 } from './wgsl-values.ts';
import { whaleLightWgsl } from './whale-light.wgsl.ts';

const BEAM_WGSL = `
struct Beam {
  origin: vec4f,
  aside: vec4f,
  across: vec4f,
}
`;

export function whaleShadeWgsl(plan: PlanetPlan): string {
  return `
${whaleLightWgsl(plan)}
${BEAM_WGSL}
@group(2) @binding(0) var<uniform> beams: array<Beam, ${WHALES.length}>;

@vertex
fn shadeVertex(@location(0) rest: vec3f, @location(3) joints: vec4u, @location(4) weights: vec4f, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let whale = whales[index];
  let held = heldBy(index, joints, weights);
  let at = turnedBy(held.real, rest) + translationOf(held);
  let fromCentre = cross(whale.back.xyz, whale.heading.xyz) * at.x + whale.back.xyz * at.y + whale.heading.xyz * at.z;
  let beam = beams[index];
  return vec4f(dot(fromCentre, beam.aside.xyz) / ${f(R.halfWidth)}, dot(fromCentre, beam.across.xyz) / ${f(R.halfWidth)}, 0.5, 1.0);
}

@fragment
fn shadeFragment() -> @location(0) vec4f {
  return vec4f(1.0);
}
`;
}

export const SUN_RAYS_WGSL = `
${BEAM_WGSL}
@group(1) @binding(0) var<uniform> beams: array<Beam, ${WHALES.length}>;
@group(1) @binding(1) var whaleShade: texture_2d_array<f32>;
@group(1) @binding(2) var shadeSampler: sampler;

struct Rays {
  light: vec3f,
  shade: f32,
}

fn throughWall(origin: f32, direction: f32, low: f32, high: f32) -> vec2f {
  let safe = select(direction, 1e-6, abs(direction) < 1e-6);
  let one = (low - origin) / safe;
  let two = (high - origin) / safe;
  return vec2f(min(one, two), max(one, two));
}

fn marchBeam(which: i32, origin: vec3f, direction: vec3f, limit: f32, sun: vec3f, jitter: f32) -> Rays {
  let beam = beams[which];
  let size = beam.origin.w;
  let shows = beam.aside.w;
  var rays = Rays(vec3f(0.0), 0.0);
  if (shows <= 0.0) {
    return rays;
  }
  let axes = mat3x3f(beam.aside.xyz, beam.across.xyz, sun);
  let entering = ((origin - beam.origin.xyz) * axes) / size;
  let along = (direction * axes) / size;
  let x = throughWall(entering.x, along.x, ${f(-R.halfWidth)}, ${f(R.halfWidth)});
  let y = throughWall(entering.y, along.y, ${f(-R.halfWidth)}, ${f(R.halfWidth)});
  let z = throughWall(entering.z, along.z, ${f(-R.mostLengths)}, 0.0);
  let start = max(max(x.x, y.x), max(z.x, 0.0));
  let end = min(min(x.y, y.y), min(z.y, limit));
  if (end <= start) {
    return rays;
  }
  let toward = dot(direction, sun);
  let phase = ${f(R.aside)} + henyeyGreenstein(toward, ${f(R.phase)});
  let stepLength = (end - start) / ${R.steps}.0;
  for (var i = 0; i < ${R.steps}; i++) {
    let t = start + (f32(i) + 0.5 + (jitter - 0.5) * ${f(R.scatterSteps)}) * stepLength;
    let q = entering + along * t;
    let p = origin + direction * t;
    let edge = smoothstep(${f(R.halfWidth)}, ${f(R.halfWidth * 0.2)}, length(q.xy)) * smoothstep(${f(-R.mostLengths)}, ${f(-R.mostLengths * 0.6)}, q.z) * smoothstep(0.0, -0.12, q.z);
    if (edge <= 0.0) {
      continue;
    }
    let blur = ${f(R.blurs)} * (0.25 - q.z) * 0.5;
    let share = q.xy / ${f(2 * R.halfWidth)} * vec2f(1.0, -1.0) + 0.5;
    var hidden = 0.0;
    for (var corner = 0; corner < 4; corner++) {
      let offset = vec2f(f32(corner & 1) - 0.5, f32(corner >> 1u) - 0.5) * blur;
      hidden += 0.25 * textureSampleLevel(whaleShade, shadeSampler, share + offset, which, 0.0).r;
    }
    let around = q.xy / max(length(q.xy), 1e-4) * ${f(R.streaks)} + q.xy * ${f(R.streaksDrawnOut)};
    let woven = textureSampleLevel(cloudShape, cloudSampler, vec3f(around, frame.camera.w * ${f(R.streakDrift)} + beam.across.w), 0.0);
    let streak = smoothstep(0.42, 0.62, woven.r * 0.65 + woven.g * 0.35);
    let dust = exp(-max(length(p) - PLANET_RADIUS, 0.0) / ${f(R.dustSettlesMetres)});
    let sunlight = sunLightAt(p, sun, frame.sun.w);
    let inside = edge * stepLength * shows;
    rays.light += sunlight * phase * (1.0 - hidden) * mix(${f(R.between)}, 1.4, streak) * dust * inside * ${f(R.dust)};
    rays.shade += hidden * inside * ${f(R.shade)};
  }
  rays.light *= ${vec3(R.colour)};
  return rays;
}

fn sunRays(origin: vec3f, direction: vec3f, limit: f32, sun: vec3f, jitter: f32) -> Rays {
  var rays = Rays(vec3f(0.0), 0.0);
  for (var which = 0; which < ${WHALES.length}; which++) {
    let one = marchBeam(which, origin, direction, limit, sun, jitter);
    rays.light += one.light;
    rays.shade += one.shade;
  }
  return rays;
}
`;
