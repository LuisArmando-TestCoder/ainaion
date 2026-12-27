/** @central The blue ink of the clues: a painted line with a faint light of its own, sharp from near and calm from afar. CLUE_INK holds its colour and its light. */
import { SIGN_ATLAS } from '../../mesh/script/sign-atlas.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CLUE_INK = { paint: [0.02, 0.07, 0.42], shines: [0.03, 0.16, 1.0], breath: 0.12, cover: 0.94 } as const;

export const clueInkWgsl = (group: number): string => `
@group(${group}) @binding(0) var signs: texture_2d<f32>;
@group(${group}) @binding(1) var signSampler: sampler;
const INK_PAINT = ${vec3(CLUE_INK.paint)};

fn inkCover(place: vec2f) -> f32 {
  let known = (textureSample(signs, signSampler, place).r - 0.5) * ${f(2 * SIGN_ATLAS.spread)};
  let soft = max(fwidth(known), 0.002);
  return smoothstep(-soft, soft, known) * ${f(CLUE_INK.cover)};
}

fn inkShine(seconds: f32, phase: f32) -> vec3f {
  return ${vec3(CLUE_INK.shines)} * (1.0 + ${f(CLUE_INK.breath)} * sin(seconds * 0.8 - phase * 2.0));
}
`;
