/** @central What every shader of the caves shares: the frame, the space the caves hang in, and their light. Each chamber keeps one family of ink, as midnight does on the land: near things are drawn from dark to pale by how much light reaches them, and distance fills with the glow of the room one stands in. */
import { CHAMBERS } from '../../world/cave/cave-look.ts';
import { FRAME } from '../frame-layout.ts';
import { defineStruct } from '../struct-layout.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { f } from './wgsl-values.ts';

export const INK_ROWS = CHAMBERS.length * 5;

export const CAVE_FRAME = defineStruct('CaveFrame', [
  { name: 'up', type: 'vec4f' },
  { name: 'across', type: 'vec4f' },
  { name: 'inward', type: 'vec4f' },
  { name: 'eye', type: 'vec4f' },
  { name: 'being', type: 'vec4f' },
  { name: 'pool', type: 'vec4f' },
  { name: 'film', type: 'vec4f' },
  { name: 'fall', type: 'vec4f' },
  { name: 'air', type: 'vec4f' },
  { name: 'day', type: 'vec4f' },
  { name: 'gallery', type: 'vec4f' },
  { name: 'swirl', type: 'vec4f' },
]);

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

export const CAVE_COMMON_WGSL = `
${FRAME.wgsl}
${CAVE_FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> cave: CaveFrame;
@group(0) @binding(2) var<uniform> inks: array<vec4f, ${INK_ROWS}>;
${CUT_WGSL}
const DEEPEST = ${f(CHAMBERS.length - 1)};

fn caveWorld(local: vec3f) -> vec3f {
  return normalize(cave.up.xyz * cave.up.w + cave.across.xyz * local.x + cave.inward.xyz * local.z) * (cave.up.w + local.y);
}

fn caveLocal(world: vec3f) -> vec3f {
  let spread = cave.up.w / dot(world, cave.up.xyz);
  return vec3f(dot(world, cave.across.xyz) * spread, length(world) - cave.up.w, dot(world, cave.inward.xyz) * spread);
}

fn caveTurned(way: vec3f) -> vec3f {
  return cave.across.xyz * way.x + cave.up.xyz * way.y + cave.inward.xyz * way.z;
}

fn paintOf(depth: f32, row: u32) -> vec3f {
  let place = clamp(depth, 0.0, DEEPEST - 0.001);
  let start = u32(place);
  return mix(inks[start * 5u + row].rgb, inks[start * 5u + 5u + row].rgb, place - f32(start));
}

fn stoneOf(depth: f32) -> vec4f {
  let place = clamp(depth, 0.0, DEEPEST - 0.001);
  let start = u32(place);
  return mix(inks[start * 5u + 4u], inks[start * 5u + 9u], place - f32(start));
}

${CAVE_INK_WGSL}
fn caveNeon(depth: f32) -> vec3f {
  return paintOf(depth, 3u);
}

fn whiteReach(z: f32) -> f32 {
  let near = clamp(1.0 + (z - 1.5) / ${f(CAVE_LIGHT.whiteReaches)}, 0.0, 1.0);
  return near * near;
}

fn hazeOver(color: vec3f, metres: f32) -> vec3f {
  let share = (1.0 - exp(-metres / cave.air.z)) * (1.0 - cave.eye.w);
  return mix(color, caveInk(cave.inward.w, ${f(CAVE_LIGHT.glowTone)}) * cave.air.w, share);
}
`;
