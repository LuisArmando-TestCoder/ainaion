import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { FRAME } from '../frame-layout.ts';
import { CUBE_SPHERE_WGSL } from './terrain-field.wgsl.ts';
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

export const WORLD_BINDINGS_WGSL = `
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<storage, read> heights: array<f32>;
@group(0) @binding(2) var<storage, read> surface: array<u32>;
@group(0) @binding(3) var sandBed: texture_2d<f32>;
@group(0) @binding(4) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(5) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(6) var lutSampler: sampler;
@group(0) @binding(7) var sandSampler: sampler;
@group(0) @binding(8) var windField: texture_2d<f32>;
`;

export function commonWgsl(seed: number): string {
  return `
${FRAME.wgsl}
${WORLD_WGSL}
const SEED: u32 = ${seed >>> 0}u;
${SKY_WGSL}
${ATMOSPHERE_MEDIA_WGSL}
${ATMOSPHERE_LOOKUP_WGSL}
${CUBE_SPHERE_WGSL}
`;
}
