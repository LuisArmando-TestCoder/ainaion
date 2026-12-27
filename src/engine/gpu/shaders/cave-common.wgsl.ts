/** @central What every shader of the caves shares: the frame, the space the caves hang in, and their light. Each chamber keeps one family of ink, as midnight does on the land: near things are drawn from dark to pale by how much light reaches them, and distance fills with the glow of the room one stands in. */
import { CHAMBERS } from '../../world/cave/cave-look.ts';
import { FRAME } from '../frame-layout.ts';
import { defineStruct } from '../struct-layout.ts';
import { CAVE_INK_WGSL, CAVE_LIGHT } from './cave-light.wgsl.ts';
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
