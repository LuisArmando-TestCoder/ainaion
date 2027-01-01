/** @central The light on anything made of strands: fur, hair, silk. A strand is a glass thread and not a flat skin, so it shines in a ring round itself: once white, off its outside and a little toward its root, and once in its own colour, wider and toward its tip, after the light has been inside. What is not thrown back goes round the strand, so fur has no hard edge between day and shade. `strandLit` is the soft part and `strandShine` the two rings; both know only directions, so any light and any world can use them. */
import { f } from '../../math/wgsl-values.ts';

export const STRAND_LIGHT = {
  wraps: 0.45,
  around: 0.35,
  strays: 0.16,
  outside: { leans: -0.09, crisp: 90, by: 0.16 },
  inside: { leans: 0.13, crisp: 14, by: 0.2 },
} as const;

const S = STRAND_LIGHT;

export const STRAND_LIGHT_WGSL = `
fn ringOfStrand(strand: vec3f, halfway: vec3f, crisp: f32) -> f32 {
  let along = dot(strand, halfway);
  return pow(max(1.0 - along * along, 1e-6), 0.5 * crisp);
}

fn strandLit(n: vec3f, strand: vec3f, toLight: vec3f) -> f32 {
  let along = dot(strand, toLight);
  let wrapped = clamp((dot(n, toLight) + ${f(S.wraps)}) / ${f(1 + S.wraps)}, 0.0, 1.0);
  return wrapped * mix(1.0, sqrt(max(1.0 - along * along, 0.0)), ${f(S.around)});
}

fn strandShine(n: vec3f, strand: vec3f, toLight: vec3f, toLens: vec3f, tone: vec3f, chance: f32) -> vec3f {
  let halfway = normalize(toLight + toLens);
  let strays = (chance - 0.5) * ${f(S.strays)};
  let outside = ringOfStrand(normalize(strand + n * (${f(S.outside.leans)} + strays)), halfway, ${f(S.outside.crisp)});
  let inside = ringOfStrand(normalize(strand + n * (${f(S.inside.leans)} + strays)), halfway, ${f(S.inside.crisp)});
  let faces = smoothstep(-0.2, 0.5, dot(n, toLight));
  return (${f(S.outside.by)} * outside + ${f(S.inside.by)} * inside * tone) * faces;
}
`;
