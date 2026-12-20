import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { FRAME } from '../frame-layout.ts';
import { ATMOSPHERE_LOOKUP_WGSL, ATMOSPHERE_MEDIA_WGSL } from './atmosphere.wgsl.ts';

export const SKY_WGSL = `
const SUN_COLOR = vec3f(1.0, 0.96, 0.9);
const NIGHT_LIGHT = vec3f(0.010, 0.013, 0.022);
const PI = 3.14159265;

fn raySphere(origin: vec3f, direction: vec3f, radius: f32) -> vec2f {
  let b = dot(origin, direction);
  let c = dot(origin, origin) - radius * radius;
  let disc = b * b - c;
  if (disc < 0.0) {
    return vec2f(1e9, -1e9);
  }
  let s = sqrt(disc);
  return vec2f(-b - s, -b + s);
}

fn henyeyGreenstein(cosine: f32, g: f32) -> f32 {
  let g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * cosine, 1.5));
}

fn skyAmbient(up: vec3f, sun: vec3f) -> vec3f {
  let day = smoothstep(-0.25, 0.35, dot(up, sun));
  return mix(NIGHT_LIGHT, vec3f(0.30, 0.36, 0.50), day);
}

fn tonemap(color: vec3f) -> vec3f {
  let mapped = clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
  return pow(mapped, vec3f(1.0 / 2.2));
}

fn grain(pixel: vec2f, frameIndex: f32) -> f32 {
  let h = hash3(vec3i(vec2i(pixel), 0), u32(frameIndex));
  return (f32(h) / 4294967295.0 - 0.5) * 0.014;
}
`;

export const VOXEL_WGSL = `
fn cubeTexel(d: vec3f) -> vec3i {
  let a = abs(d);
  var face = 0;
  var uv = vec2f(0.0);
  if (a.x >= a.y && a.x >= a.z) {
    face = select(1, 0, d.x > 0.0);
    uv = vec2f(select(d.z, -d.z, d.x > 0.0), -d.y) / a.x;
  } else if (a.y >= a.z) {
    face = select(3, 2, d.y > 0.0);
    uv = vec2f(d.x, select(-d.z, d.z, d.y > 0.0)) / a.y;
  } else {
    face = select(5, 4, d.z > 0.0);
    uv = vec2f(select(-d.x, d.x, d.z > 0.0), -d.y) / a.z;
  }
  let size = f32(textureDimensions(cellCube).x);
  let texel = clamp(vec2i(floor((uv + 1.0) * 0.5 * size)), vec2i(0), vec2i(i32(size) - 1));
  return vec3i(texel, face);
}

fn solidAt(p: vec3f) -> bool {
  let r = length(p);
  if (r < PLANET_RADIUS) {
    return true;
  }
  if (r >= TERRAIN_TOP) {
    return false;
  }
  let texel = cubeTexel(p / r);
  let cell = textureLoad(cellCube, texel.xy, texel.z, 0).r;
  let layer = u32((r - PLANET_RADIUS) / LAYER_HEIGHT);
  return ((columns[cell] >> layer) & 1u) == 1u;
}

fn voxelShadow(origin: vec3f, sun: vec3f) -> f32 {
  var t = 0.06;
  var stepLength = 0.22;
  for (var i = 0; i < 72; i++) {
    let p = origin + sun * t;
    if (dot(p, p) >= TERRAIN_TOP * TERRAIN_TOP) {
      return 1.0;
    }
    if (solidAt(p)) {
      return 0.0;
    }
    stepLength *= 1.055;
    t += stepLength;
  }
  return 1.0;
}
`;

export const WORLD_BINDINGS_WGSL = `
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> columns: array<u32>;
@group(0) @binding(2) var cellCube: texture_2d_array<u32>;
@group(0) @binding(3) var<uniform> footprints: array<vec4f, FOOTPRINT_SLOTS>;
@group(0) @binding(4) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(5) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(6) var lutSampler: sampler;
`;

export function commonWgsl(seed: number, footprintSlots: number): string {
  return `
${FRAME.wgsl}
${WORLD_WGSL}
const SEED: u32 = ${seed >>> 0}u;
const FOOTPRINT_SLOTS: u32 = ${footprintSlots}u;
${SKY_WGSL}
${ATMOSPHERE_MEDIA_WGSL}
${ATMOSPHERE_LOOKUP_WGSL}
`;
}
