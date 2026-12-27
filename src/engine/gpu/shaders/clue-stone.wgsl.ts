/** @central The stones of the open land that a clue is written on: weathered grey rock, darker and greener at the foot, and the ink on their face, which takes the light of the day and shines a little by night. A text that belongs to the night leaves its stone bare by day. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { clueInkWgsl } from './clue-ink.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const STONE_LOOK = { stone: [0.38, 0.375, 0.36], dark: [0.23, 0.23, 0.222], moss: [0.07, 0.1, 0.035], mossTo: 0.75, shineByDay: 0.8, shineByNight: 0.45, night: [-0.08, 0.06] } as const;

const L = STONE_LOOK;

export function clueStoneWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}

struct Stone {
  root: vec4f,
  across: vec4f,
  up: vec4f,
  out: vec4f,
}
@group(1) @binding(0) var<storage, read> stones: array<Stone>;
${clueInkWgsl(2)}

fn standing(stone: Stone, at: vec3f) -> vec3f {
  return stone.root.xyz + stone.across.xyz * at.x + stone.up.xyz * at.y + stone.out.xyz * at.z;
}

fn nightAt(world: vec3f) -> f32 {
  return 1.0 - smoothstep(${f(L.night[0])}, ${f(L.night[1])}, dot(normalize(world), frame.sun.xyz));
}

struct StoneOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) at: vec3f,
  @location(2) normal: vec3f,
  @location(3) @interpolate(flat) own: f32,
}

@vertex
fn stoneVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @builtin(instance_index) index: u32) -> StoneOut {
  let stone = stones[index];
  let world = standing(stone, at);
  return StoneOut(frame.viewProjection * vec4f(world, 1.0), world, at, normalize(standing(stone, normal) - stone.root.xyz), f32(index));
}

@fragment
fn stoneFragment(in: StoneOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let p = in.at + in.own * 7.1;
  let broad = gradientNoise3(p * 1.7, 401u);
  let grain = gradientNoise3(p * 11.0, 402u);
  let fine = gradientNoise3(p * 43.0, 403u);
  let age = clamp(0.5 + broad * 0.9 + grain * 0.35, 0.0, 1.0);
  let moss = smoothstep(${f(L.mossTo)}, 0.1, in.at.y + broad * 0.9 + grain * 0.3);
  let albedo = mix(mix(${vec3(L.dark)}, ${vec3(L.stone)}, age) * (1.0 + 0.3 * fine), ${vec3(L.moss)}, moss * 0.8);
  let dents = vec3f(grain, gradientNoise3(p * 11.0 + 31.0, 404u), gradientNoise3(p * 11.0 + 57.0, 405u));
  let n = normalize(in.normal + dents * 0.22);
  return vec4f(drySurface(in.world, n, albedo, 0.55 + 0.45 * smoothstep(0.0, 0.8, in.at.y)), 1.0);
}

struct InkOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) place: vec2f,
  @location(2) phase: f32,
  @location(3) @interpolate(flat) out: vec3f,
  @location(4) @interpolate(flat) shown: f32,
}

@vertex
fn inkVertex(@location(0) at: vec3f, @location(1) place: vec2f, @location(2) phase: f32, @builtin(instance_index) index: u32) -> InkOut {
  let stone = stones[index];
  let world = standing(stone, at);
  let shown = mix(1.0, nightAt(stone.root.xyz), stone.root.w);
  return InkOut(frame.viewProjection * vec4f(world, 1.0), world, place, phase, stone.out.xyz, shown);
}

@fragment
fn inkFragment(in: InkOut) -> @location(0) vec4f {
  let cover = inkCover(in.place) * in.shown;
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let shine = mix(${f(L.shineByDay)}, ${f(L.shineByNight)}, nightAt(in.world));
  return vec4f(drySurface(in.world, in.out, INK_PAINT, 1.0) + inkShine(frame.camera.w, in.phase) * shine, cover);
}
`;
}
