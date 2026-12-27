/** @central How light turns to ink in the caves: near things are drawn from dark to pale in the inks of their own cave by how much light reaches them. Whoever takes this in says what paintOf gives. */
import { f } from './wgsl-values.ts';

export const CAVE_LIGHT = {
  gain: 1.6,
  knee: 0.13,
  nearTone: 0.95,
  inked: 0.7,
  paleGain: 1.6,
  inkGain: 0.85,
  dark: 0.34,
  darkOnPale: 1.6,
  ambient: 0.0012,
  neonGain: 2.1,
  whiteReaches: 24,
  glowTone: 0.05,
} as const;

export const CAVE_INK_WGSL = `
fn caveInk(depth: f32, tone: f32) -> vec3f {
  let t = clamp(tone, 0.0, 1.0);
  let lower = mix(paintOf(depth, 0u), paintOf(depth, 1u), smoothstep(0.0, 0.6, t));
  return mix(lower, paintOf(depth, 2u) * ${f(CAVE_LIGHT.paleGain)}, pow(smoothstep(0.45, 1.0, t), 1.6)) * ${f(CAVE_LIGHT.inkGain)};
}

fn intoDark(light: vec3f, pale: f32) -> vec3f {
  let level = max(max(light.r, light.g), light.b);
  return light * level / (level + ${f(CAVE_LIGHT.dark)} * (1.0 + pale * ${f(CAVE_LIGHT.darkOnPale)}));
}

fn brightnessOf(light: vec3f) -> f32 {
  return dot(light, vec3f(0.2126, 0.7152, 0.0722));
}

fn inkedLight(lit: vec3f, depth: f32, bright: f32) -> vec3f {
  let level = max(max(lit.r, lit.g), lit.b) * 0.5 + brightnessOf(lit) * 0.5;
  let tone = ${f(CAVE_LIGHT.nearTone)} * level / (level + ${f(CAVE_LIGHT.knee)});
  return mix(lit, caveInk(depth, tone) * smoothstep(0.0, 0.05, level), ${f(CAVE_LIGHT.inked)} * (1.0 - bright));
}
`;
