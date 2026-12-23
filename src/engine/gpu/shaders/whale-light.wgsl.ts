/** @central What the skin and the gas of a space whale share: its pose, how it swims, its hues, and the light that reaches it. Four lights fall on it: the sun through the planet's air and shadow, sunlight thrown back by Saturn's day side, the fire around the black hole, and faint starlight from everywhere. */
import { TO_BLACK_HOLE } from '../../world/black-hole.ts';
import { TO_SATURN } from '../../world/saturn.ts';
import { NEBULA, SPACE_WHALE as W, WHALE_LIMBS, WHALES, type WhaleLimb } from '../../world/space-whale.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';

const TAU = 2 * Math.PI;
export const f = (value: number): string => value.toFixed(4);
export const limb = (name: WhaleLimb): string => `${WHALE_LIMBS.indexOf(name)}.0`;
export const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export function whaleLightWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
struct Whale {
  place: vec4f,
  heading: vec4f,
  back: vec4f,
}

@group(1) @binding(0) var<uniform> whales: array<Whale, ${WHALES.length}>;
@group(1) @binding(1) var billows: texture_3d<f32>;
@group(1) @binding(2) var wisps: texture_3d<f32>;
@group(1) @binding(3) var gasSampler: sampler;

const WHALE_TO_SATURN = ${vec3(TO_SATURN)};
const WHALE_TO_HOLE = ${vec3(TO_BLACK_HOLE)};
const SATURN_LIGHT = vec3f(1.0, 0.82, 0.58);
const HOLE_LIGHT = vec3f(1.0, 0.5, 0.18);
const STARLIGHT = vec3f(0.05, 0.09, 0.15);

struct Hues {
  deep: vec3f,
  main: vec3f,
  bright: vec3f,
}

fn huesOf(tint: f32) -> Hues {
  return Hues(
    mix(vec3f(0.01, 0.12, 0.2), vec3f(0.06, 0.05, 0.24), tint),
    mix(vec3f(0.01, 0.46, 0.4), vec3f(0.08, 0.2, 0.8), tint),
    mix(vec3f(0.36, 0.78, 0.26), vec3f(0.75, 0.42, 1.0), tint),
  );
}

fn beatOf(whale: Whale) -> f32 {
  return frame.camera.w * ${f(TAU / W.strokeSeconds)} * sqrt(96.0 / whale.place.w) + whale.heading.w * ${f(TAU)};
}

fn spineLift(z: f32, beat: f32) -> f32 {
  let behind = max(0.22 - z, 0.0);
  return ${f(W.tailSweep)} * behind * behind * sin(beat - ${f(W.bendsPerLength)} * behind) - 0.006 * sin(beat);
}

struct SpaceLight {
  sun: vec3f,
  saturn: vec3f,
  hole: vec3f,
}

fn spaceLightAt(world: vec3f) -> SpaceLight {
  let daySide = 0.5 - 0.5 * dot(WHALE_TO_SATURN, frame.sun.xyz);
  let planet = max(raySphere(world, WHALE_TO_SATURN, PLANET_RADIUS).x, 0.0);
  let saturnSeen = select(1.0, 0.0, planet > 0.0 && planet < 1e8);
  return SpaceLight(
    sunLightAt(world, frame.sun.xyz, frame.sun.w),
    SATURN_LIGHT * frame.sun.w * daySide * saturnSeen * ${f(NEBULA.saturnShine)},
    HOLE_LIGHT * ${f(NEBULA.holeShine)},
  );
}

fn towardLight(n: vec3f, light: vec3f) -> f32 {
  return clamp(0.8 * dot(n, light) + 0.2, 0.0, 1.0);
}
`;
}
