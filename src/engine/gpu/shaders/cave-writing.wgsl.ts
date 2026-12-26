/** @central The blue paint of the cave writing: lines rubbed on rough stone by hand, worn where the stone stands out, that glow as the moss does. WRITING_LOOK holds the colour, the wear and the glow. */
import { SIGN_ATLAS } from '../../mesh/script/sign-atlas.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { f } from './wgsl-values.ts';

export const WRITING_LOOK = { blue: [0.008, 0.06, 0.8], pale: [0.1, 0.42, 1.0], gain: 1.5, glow: 0.13, glowFalls: 3.4, wear: 0.16, wearMetres: 0.55, handMetres: 1.7, hand: 0.012, bold: 0.004, bolderAfar: 0.5, breath: 0.14 } as const;

const L = WRITING_LOOK;
const vec = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export const CAVE_WRITING_WGSL = `
${CAVE_COMMON_WGSL}
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var grainSampler: sampler;
@group(1) @binding(0) var signs: texture_2d<f32>;
@group(1) @binding(1) var signSampler: sampler;

struct WritingOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) place: vec2f,
  @location(2) phase: f32,
  @location(3) world: vec3f,
}

@vertex
fn writingVertex(@location(0) at: vec3f, @location(1) place: vec2f, @location(2) phase: f32) -> WritingOut {
  let world = caveWorld(at);
  return WritingOut(frame.viewProjection * vec4f(world, 1.0), at, place, phase, world);
}

@fragment
fn writingFragment(in: WritingOut) -> @location(0) vec4f {
  let rough = textureSampleLevel(grain, grainSampler, in.local / ${f(L.wearMetres)}, 0.0);
  let hand = textureSampleLevel(grain, grainSampler, in.local.zxy / ${f(L.handMetres)}, 0.0);
  let known = (textureSample(signs, signSampler, in.place).r - 0.5) * ${f(2 * SIGN_ATLAS.spread)};
  let soft = max(fwidth(known), 0.002);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let ink = known + ${f(L.bold)} + min(soft * ${f(L.bolderAfar)}, 0.02) + (hand.g - 0.5) * ${f(L.hand)};
  let line = smoothstep(-soft, soft, ink);
  let worn = 1.0 - ${f(L.wear)} * 4.0 * smoothstep(0.5, 0.8, rough.b) * smoothstep(0.35, 0.7, rough.g);
  let paint = line * clamp(worn, 0.25, 1.0);
  let halo = exp(min(known, 0.0) * ${f(L.glowFalls / SIGN_ATLAS.spread)}) * smoothstep(0.0, 0.25, 1.0 + known / ${f(SIGN_ATLAS.spread)}) * ${f(L.glow)};
  let breath = 1.0 + ${f(L.breath)} * sin(frame.camera.w * 0.8 - in.phase * 0.5);
  let colour = mix(${vec(L.blue)}, ${vec(L.pale)}, 0.65 * smoothstep(0.3, 0.75, rough.g + rough.a * 0.3));
  let light = (colour * paint * ${f(L.gain)} + ${vec(L.blue)} * halo * (1.0 - paint)) * breath;
  return vec4f(light, paint * 0.92);
}
`;
