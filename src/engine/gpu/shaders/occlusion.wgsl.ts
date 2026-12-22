/** @central Ambient occlusion from the depth picture. Each half-resolution pixel sends a few short rays over its hemisphere, turned differently per pixel and per frame, and then neighbours on the same surface pool what they found, so few rays look like many. */
import { FRAME } from '../frame-layout.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';

export const OCCLUSION = {
  downscale: 2,
  bearings: 4,
  stepsPerBearing: 3,
  reachMetres: 0.9,
  widestReachShare: 0.12,
  strength: 2.7,
  darkest: 0.25,
  bias: 0.12,
  fadeFrom: 60,
  fadeBy: 160,
  poolRadius: 2,
  sameSurface: 0.04,
} as const;

const f = (value: number): string => value.toFixed(4);

const OCCLUSION_BINDINGS_WGSL = `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var sceneDepth: texture_depth_2d;
@group(0) @binding(2) var found: texture_2d<f32>;
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
`;

export const OCCLUSION_WGSL = `
${OCCLUSION_BINDINGS_WGSL}
const TURN = 6.2831853;

fn placeAt(pixel: vec2i) -> vec3f {
  let size = frame.screen.xy;
  let inside = clamp(pixel, vec2i(0), vec2i(size) - vec2i(1));
  let ndc = vec2f((f32(inside.x) + 0.5) / size.x * 2.0 - 1.0, 1.0 - (f32(inside.y) + 0.5) / size.y * 2.0);
  return unproject(ndc, max(textureLoad(sceneDepth, inside, 0), 1e-4));
}

fn gentler(here: vec3f, ahead: vec3f, behind: vec3f) -> vec3f {
  let forward = ahead - here;
  let backward = here - behind;
  let ahead2 = dot(forward, forward);
  let behind2 = dot(backward, backward);
  return select(backward, forward, ahead2 > 0.0 && (ahead2 < behind2 || behind2 <= 0.0));
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(clip.xy) * ${OCCLUSION.downscale};
  let depth = textureLoad(sceneDepth, min(pixel, vec2i(frame.screen.xy) - vec2i(1)), 0);
  let here = placeAt(pixel);
  let toCamera = frame.camera.xyz - here;
  let away = length(toCamera);
  if (depth <= 0.0 || away > ${f(OCCLUSION.fadeBy)}) {
    return vec4f(1.0, away, 0.0, 1.0);
  }
  let across = gentler(here, placeAt(pixel + vec2i(1, 0)), placeAt(pixel - vec2i(1, 0)));
  let down = gentler(here, placeAt(pixel + vec2i(0, 1)), placeAt(pixel - vec2i(0, 1)));
  var normal = normalize(cross(across, down));
  normal = select(-normal, normal, dot(normal, toCamera) > 0.0);
  let lens = frame.viewProjection;
  let focal = length(vec3f(lens[0].y, lens[1].y, lens[2].y));
  let pixelsPerMetre = focal * 0.5 * frame.screen.y / away;
  let reach = min(${f(OCCLUSION.reachMetres)} * pixelsPerMetre, ${f(OCCLUSION.widestReachShare)} * frame.screen.y);
  let noise = interleaved(clip.xy, f32(u32(frame.screen.z) % 64u));
  var blocked = 0.0;
  for (var bearing = 0; bearing < ${OCCLUSION.bearings}; bearing++) {
    let angle = (f32(bearing) + noise) * TURN / ${OCCLUSION.bearings}.0;
    let heading = vec2f(cos(angle), sin(angle));
    for (var step = 0; step < ${OCCLUSION.stepsPerBearing}; step++) {
      let share = (f32(step) + fract(noise * 7.13) + 0.15) / ${OCCLUSION.stepsPerBearing}.0;
      let toward = placeAt(pixel + vec2i(heading * reach * share)) - here;
      let distance = length(toward);
      let rise = max(dot(normal, toward) / max(distance, 1e-4) - ${f(OCCLUSION.bias)}, 0.0);
      blocked += rise * (1.0 - smoothstep(0.4, 1.0, distance / ${f(OCCLUSION.reachMetres)}));
    }
  }
  let open = max(1.0 - blocked * ${f(OCCLUSION.strength / (OCCLUSION.bearings * OCCLUSION.stepsPerBearing))}, ${f(OCCLUSION.darkest)});
  return vec4f(mix(open, 1.0, smoothstep(${f(OCCLUSION.fadeFrom)}, ${f(OCCLUSION.fadeBy)}, away)), away, 0.0, 1.0);
}
`;

export const OCCLUSION_POOL_WGSL = `
${OCCLUSION_BINDINGS_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let centre = vec2i(clip.xy);
  let extent = vec2i(textureDimensions(found)) - vec2i(1);
  let here = textureLoad(found, centre, 0);
  var pooled = 0.0;
  var total = 0.0;
  for (var y = -${OCCLUSION.poolRadius}; y <= ${OCCLUSION.poolRadius}; y++) {
    for (var x = -${OCCLUSION.poolRadius}; x <= ${OCCLUSION.poolRadius}; x++) {
      let neighbour = textureLoad(found, clamp(centre + vec2i(x, y), vec2i(0), extent), 0);
      let weight = 1.0 - smoothstep(0.0, ${f(OCCLUSION.sameSurface)}, abs(neighbour.g - here.g) / max(here.g, 1e-3)) + 1e-4;
      pooled += neighbour.r * weight;
      total += weight;
    }
  }
  return vec4f(pooled / total, here.g, 0.0, 1.0);
}
`;
