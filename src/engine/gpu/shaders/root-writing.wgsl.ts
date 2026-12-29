/** @central The ink of the words written on the roots. It lies on the stone like paint, worn in places, and shines softly close to where the clue stands. */
import { WRITTEN_LINES_WGSL } from '../../techniques/index.ts';
import { ROOT_CLUE } from '../../world/clues/clue-walls.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { CLUE_INK } from './clue-ink.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const ROOT_INK = { dried: [0.012, 0.012, 0.02] } as const;

export const rootWritingWgsl = (shinesAt: Spot): string => `
${ROOTS_COMMON_WGSL}
@group(1) @binding(0) var signs: texture_2d<f32>;
@group(1) @binding(1) var signSampler: sampler;
${WRITTEN_LINES_WGSL}

struct WritingOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) place: vec2f,
  @location(2) world: vec3f,
}

@vertex
fn writingVertex(@location(0) at: vec3f, @location(1) place: vec2f) -> WritingOut {
  let world = rootsWorld(at);
  return WritingOut(frame.viewProjection * vec4f(world, 1.0), at, place, world);
}

@fragment
fn writingFragment(in: WritingOut) -> @location(0) vec4f {
  let line = writtenLine(writtenAt(in.place), 0.004, (grainAt(in.local * 0.9) - 0.5) * 0.06);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let paint = line * (0.72 + 0.28 * smoothstep(0.3, 0.6, grainAt(in.local * 2.3)));
  let shines = 1.0 - smoothstep(${f(ROOT_CLUE.reach)}, ${f(ROOT_CLUE.reach + 1)}, distance(in.local, ${vec3([...shinesAt])}));
  return vec4f(mix(${vec3([...ROOT_INK.dried])}, ${vec3(CLUE_INK.shines)}, shines) * paint, paint);
}
`;
