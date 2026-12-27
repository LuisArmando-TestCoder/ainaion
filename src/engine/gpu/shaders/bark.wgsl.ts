/** @central The bark of a living tree, for any shader that draws one. Long plates run up the trunk between dark furrows, wander a little as they climb, crack across here and there and carry fine fibres. Where the low sun catches the rim of a plate it lights up warm, and out of the sun the furrows stay almost black. The shader brings gradientNoise3; grain is the share of the way around the trunk and the metres along it. */
import { f, vec3 } from './wgsl-values.ts';

export const WOOD_BARK = {
  plates: 4.4, climbs: 0.34, wanders: 1.6, furrow: [0.03, 0.42],
  cracks: { around: 3.4, along: 1.9, from: [0.0, 0.08], deep: 0.6 },
  fibres: { around: 27, along: 1.3, share: 0.6 },
  deep: [0.3, 0.27, 0.25], crest: [2.05, 1.85, 1.6], relief: 0.1,
  hollow: 0.12, shade: 0.72,
  rim: { light: [1.0, 0.74, 0.42], strength: 0.9, sharpness: 3 },
} as const;

const L = WOOD_BARK;

export const BARK_WGSL = `
fn barkHeight(grain: vec2f, near: f32) -> f32 {
  let turn = grain.x * ${f(2 * Math.PI)};
  let ring = vec2f(cos(turn), sin(turn));
  let wander = gradientNoise3(vec3f(ring * 1.5, grain.y * 0.3), 90u) * ${f(L.wanders)};
  let around = ring * ${f(L.plates)} + wander;
  let plate = smoothstep(${L.furrow.map(f).join(', ')}, abs(gradientNoise3(vec3f(around.x, grain.y * ${f(L.climbs)}, around.y), 91u)));
  if (near <= 0.0) {
    return plate * 0.85;
  }
  let split = abs(gradientNoise3(vec3f(ring.x * ${f(L.cracks.around)}, grain.y * ${f(L.cracks.along)} + wander, ring.y * ${f(L.cracks.around)}), 96u));
  let cracked = (1.0 - smoothstep(${L.cracks.from.map(f).join(', ')}, split)) * ${f(L.cracks.deep)};
  let fibre = gradientNoise3(vec3f(ring.x * ${f(L.fibres.around)}, grain.y * ${f(L.fibres.along)}, ring.y * ${f(L.fibres.around)}), 92u) * ${f(L.fibres.share)};
  return clamp(plate * (0.85 + (fibre - cracked) * near), 0.0, 1.0);
}

fn barkPaint(paint: vec3f, height: f32) -> vec3f {
  return paint * mix(${vec3(L.deep)}, ${vec3(L.crest)}, height);
}

fn barkOpen(height: f32) -> f32 {
  return mix(${f(L.hollow)}, ${f(L.shade)}, height);
}

fn barkRim(n: vec3f, toEye: vec3f, sun: vec3f, height: f32) -> vec3f {
  let edge = pow(max(1.0 - abs(dot(n, toEye)), 0.0), ${f(L.rim.sharpness)});
  return ${vec3(L.rim.light)} * edge * height * max(dot(n, sun), 0.0) * ${f(L.rim.strength)};
}
`;
