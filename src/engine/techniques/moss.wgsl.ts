/** @central Where moss grows and what it looks like, for any surface of the world. It settles on what faces up, near the ground and where the air is damp, in broad patches that break into cushions at their rim. Whoever draws bark, rock or stone asks mossOver for its share and its paint. */
export const MOSS = {
  patchMetres: 0.9,
  cushionMetres: 0.13,
  tuftMetres: 0.022,
  risesMetres: 1.6,
  settles: 0.34,
  damp: 0.3,
  comes: 0.5,
  full: 0.66,
} as const;

const f = (value: number): string => value.toFixed(4);

export const MOSS_WGSL = `
struct Moss {
  share: f32,
  relief: f32,
  paint: vec3f,
}

fn mossOver(p: vec3f, facesUp: f32, metresUp: f32, mossy: f32, detail: f32, paint: vec3f) -> Moss {
  let patches = 0.5 + 0.5 * gradientNoise3(p * ${f(1 / MOSS.patchMetres)}, 81u);
  let cushions = 0.5 + 0.5 * gradientNoise3(p * ${f(1 / MOSS.cushionMetres)}, 82u);
  let tufts = 0.5 + 0.5 * gradientNoise3(p * ${f(1 / MOSS.tuftMetres)}, 85u) * detail;
  let held = mossy * 0.72 + ${f(MOSS.settles)} * facesUp + ${f(MOSS.damp)} * exp(-max(metresUp, 0.0) * ${f(1 / MOSS.risesMetres)}) + 0.55 * (patches - 0.5) + 0.3 * (cushions - 0.5);
  let share = smoothstep(${f(MOSS.comes)}, ${f(MOSS.full)}, held);
  let sunlit = paint * vec3f(1.25, 1.18, 0.75);
  let deep = paint * vec3f(0.5, 0.62, 0.55);
  return Moss(share, cushions * share, mix(deep, sunlit, clamp(cushions * 0.9 + 0.7 * (tufts - 0.5) + 0.3 * (patches - 0.5) + 0.15 * facesUp, 0.0, 1.0)));
}
`;
