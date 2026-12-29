/** @central The two halves of the sun rays below whatever flies. SILHOUETTE_WGSL draws a flyer as the sun sees it, one small picture for each beam: a kind of flyer only has to say where its points stand in the world and hand them to `seenFromSun`. `sunRaysWgsl` walks a view ray through each beam, adds light where the picture is empty, and takes some away where the body stands before the sun. The blur grows with the distance from the flyer, as the sun is not a point. On the first planet the sky walks the beams; `raysOverLandWgsl` lays them over the air of a land that has a sky of its own. */
import { MIST_LOOK_WGSL, underCloudsWgsl } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { SUN_RAYS as R } from '../../world/sun-rays.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

const BEAM_WGSL = `
struct Beam {
  origin: vec4f,
  aside: vec4f,
  across: vec4f,
  air: vec4f,
}
`;

export const SILHOUETTE_WGSL = `
${BEAM_WGSL}
@group(2) @binding(0) var<uniform> beam: Beam;

fn seenFromSun(world: vec3f) -> vec4f {
  let away = (world - beam.origin.xyz) / (beam.origin.w * ${f(R.halfWidth)});
  return vec4f(dot(away, beam.aside.xyz), dot(away, beam.across.xyz), 0.5, 1.0);
}

@fragment
fn shadeFragment() -> @location(0) vec4f {
  return vec4f(1.0);
}
`;

interface Walk {
  readonly group: number;
  readonly steps: number;
  readonly taps: 1 | 4;
}

const oneTap = 'hidden = textureSampleLevel(flyerShade, shadeSampler, share + (vec2f(jitter, fract(jitter * 7.31)) - 0.5) * blur, which, 0.0).r;';
const fourTaps = `for (var corner = 0; corner < 4; corner++) {
      let offset = vec2f(f32(corner & 1) - 0.5, f32(corner >> 1u) - 0.5) * blur;
      hidden += 0.25 * textureSampleLevel(flyerShade, shadeSampler, share + offset, which, 0.0).r;
    }`;

export const sunRaysWgsl = ({ group, steps, taps }: Walk): string => `
${BEAM_WGSL}
@group(${group}) @binding(0) var<uniform> beams: array<Beam, ${R.beams}>;
@group(${group}) @binding(1) var flyerShade: texture_2d_array<f32>;
@group(${group}) @binding(2) var shadeSampler: sampler;
@group(${group}) @binding(3) var dustShape: texture_3d<f32>;
@group(${group}) @binding(4) var dustSampler: sampler;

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
  let stepLength = (end - start) / ${steps}.0;
  for (var i = 0; i < ${steps}; i++) {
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
    ${taps === 1 ? oneTap : fourTaps}
    let around = q.xy / max(length(q.xy), 1e-4) * ${f(R.streaks)} + q.xy * ${f(R.streaksDrawnOut)};
    let woven = textureSampleLevel(dustShape, dustSampler, vec3f(around, frame.camera.w * ${f(R.streakDrift)} + beam.across.w), 0.0);
    let streak = smoothstep(0.42, 0.62, woven.r * 0.65 + woven.g * 0.35);
    let dust = max(exp(-max(length(p) - PLANET_RADIUS, 0.0) / beam.air.y), beam.air.w * exp(q.z));
    let sunlight = sunLightAt(p, sun, frame.sun.w);
    let inside = edge * stepLength * shows;
    rays.light += sunlight * phase * (1.0 - hidden) * mix(${f(R.between)}, 1.4, streak) * dust * inside * beam.air.x;
    rays.shade += hidden * inside * beam.air.z;
  }
  rays.light *= ${vec3(R.colour)};
  return rays;
}

fn sunRays(origin: vec3f, direction: vec3f, limit: f32, sun: vec3f, jitter: f32) -> Rays {
  var rays = Rays(vec3f(0.0), 0.0);
  for (var which = 0; which < ${R.beams}; which++) {
    let one = marchBeam(which, origin, direction, limit, sun, jitter);
    rays.light += one.light;
    rays.shade += one.shade;
  }
  return rays;
}
`;

export const raysOverLandWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;
${MIST_LOOK_WGSL}
${sunRaysWgsl({ group: 2, ...R.overLand })}
@fragment
fn mistFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let look = mistLook(at.xy, 1e9);
  let start = entryMetres(look.lens, look.direction);
  let rays = sunRays(look.lens + look.direction * start, look.direction, look.seen - start, frame.sun.xyz, interleaved(at.xy, frame.screen.z));
  return vec4f(rays.light, 1.0 - exp(-rays.shade))${underCloudsWgsl(plan.recipe.shape.radius, plan.recipe.clouds)};
}
`;
