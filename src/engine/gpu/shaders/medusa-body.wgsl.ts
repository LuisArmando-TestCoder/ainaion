/** @central The shape of a medusa, shared by the shader that moves its strands and the one that draws it: the beat, the bell as a profile spun around an axis, and where every arm and thread is rooted. Lengths are in bell radii, with the axis along y. */
import { MEDUSA } from '../../world/medusa.ts';
import { MEDUSA_BODY } from '../medusa-layout.ts';
import { f } from './wgsl-values.ts';

export const MEDUSA_SHAPE = {
  bends: 1.7,
  rimDelay: 0.15,
  narrows: 0.34,
  rests: 0.05,
  rises: 0.2,
  hemFrom: 0.8,
  hemDrops: 0.09,
  lobeDrops: 0.016,
  lobeReach: 0.012,
  curlsIn: 0.07,
  jelly: 0.13,
  wavers: 0.026,
  armRing: 0.2,
  armRootHeight: 0.4,
} as const;

const S = MEDUSA_SHAPE;

export const STRANDS = MEDUSA.arms + MEDUSA.threads;

export const MEDUSA_BODY_WGSL = `
${MEDUSA_BODY.wgsl}
struct Knot {
  at: vec4f,
  speed: vec4f,
  side: vec4f,
}

const TAU = 6.2831853;
const ARMS = ${MEDUSA.arms}u;
const THREADS = ${MEDUSA.threads}u;
const THREAD_STRIDE = ${MEDUSA.threadStride}u;
const STRANDS = ${STRANDS}u;
const KNOTS = ${MEDUSA.knots}u;

@group(0) @binding(1) var<uniform> medusas: array<Medusa, ${MEDUSA.mostShown}>;

fn chance(index: u32, salt: f32) -> f32 {
  return fract(sin(f32(index) * 12.9898 + salt * 78.233) * 43758.5453);
}

fn squeezeAt(beat: f32) -> f32 {
  let share = fract(beat);
  return smoothstep(0.0, ${f(MEDUSA.squeezed)}, share) * (1.0 - smoothstep(${f(MEDUSA.squeezed)}, ${f(MEDUSA.opened)}, share));
}

fn bent(i: u32, p: vec3f) -> vec3f {
  let below = max(medusas[i].shape.x - p.y, 0.0);
  let bend = medusas[i].bend.xy;
  return p + vec3f(bend.x * below * below * 0.5, -dot(bend, p.xz) * below, bend.y * below * below * 0.5);
}

fn bellAt(i: u32, v: f32, turn: f32, beat: f32, within: f32) -> vec3f {
  let shape = medusas[i].shape;
  let squeeze = squeezeAt(beat - ${f(S.rimDelay)} * v * v);
  let grip = v * v;
  let hem = smoothstep(${f(S.hemFrom)}, 1.0, v);
  let lobe = cos(turn * shape.y);
  let waver = sin(turn * 3.0 + medusas[i].look.z * 0.7) * 0.6 + sin(turn * 5.0 - medusas[i].look.z * 0.9) * 0.4;
  let jelly = within * ${f(S.jelly)} * (1.0 - grip);
  var out = sin(v * ${f(S.bends)}) * (1.0 + grip * (${f(S.rests)} - ${f(S.narrows)} * squeeze));
  out *= 1.0 - jelly + hem * (${f(S.lobeReach)} * lobe - ${f(S.curlsIn)} * hem) + ${f(S.wavers)} * grip * waver;
  var high = cos(v * ${f(S.bends)}) * shape.x * (1.0 + ${f(S.rises)} * squeeze) * (1.0 - jelly * 1.3);
  high -= hem * (${f(S.hemDrops)} + ${f(S.lobeDrops)} * lobe) + ${f(S.wavers * 1.7)} * grip * waver;
  return bent(i, vec3f(out * cos(turn), high, out * sin(turn)));
}

fn armTurn(i: u32, strand: u32) -> f32 {
  return (f32(strand) + medusas[i].side.w) * TAU / f32(ARMS);
}

fn threadTurn(i: u32, strand: u32) -> f32 {
  return (f32(((strand - ARMS) * THREAD_STRIDE) % THREADS) + 0.7 * chance(strand, medusas[i].side.w)) * TAU / f32(THREADS);
}

fn rootOf(i: u32, strand: u32, beat: f32) -> vec3f {
  if (strand < ARMS) {
    let turn = armTurn(i, strand);
    let high = ${f(S.armRootHeight)} * medusas[i].shape.x * (1.0 + ${f(S.rises)} * squeezeAt(beat));
    return bent(i, vec3f(${f(S.armRing)} * cos(turn), high, ${f(S.armRing)} * sin(turn)));
  }
  return bellAt(i, 0.975, threadTurn(i, strand), beat, 0.5);
}

fn strandLength(i: u32, strand: u32) -> f32 {
  let own = chance(strand, 3.0 + medusas[i].side.w);
  if (strand < ARMS) {
    return medusas[i].shape.z * (0.72 + 0.28 * own);
  }
  return medusas[i].limbs.y * (0.35 + 0.65 * own);
}
`;
