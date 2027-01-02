/** @central Where moss grows and what it looks like, for any surface of the world. It settles on what faces up, near the ground and where the air is damp, in broad patches that break into cushions at their rim. Whoever draws bark, rock or stone asks mossOver for its share and its paint. Stones laid by hand ask `mossOnStones`, which costs one look into the grain and none where nothing can grow: `takes` is how much the kind of stone holds, `rich` how the place feeds it; the moss itself is then MOSS_GRAMMAR. */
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

export const MOSS_ON_STONES = { metres: 0.9, from: [0.52, 0.8], belowTakes: 0.24, until: 2.6, upTakes: 0.1, richTakes: 0.2, frays: 0.5, highest: 0.85, byPaint: 0.5 } as const;
const M = MOSS_ON_STONES;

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

export const mossOnWorksWgsl = ({ patches, salt }: { readonly patches: number; readonly salt: number }): string => `
fn mossiness(p: vec3f) -> f32 {
  return gradientNoise3(p * ${f(patches)}, ${salt}u) + 0.4 * gradientNoise3(p * ${f(patches * 3.1)}, ${salt + 1}u);
}

fn mossPaint(p: vec3f, paint: vec3f, pixel: f32) -> vec3f {
  let clumps = gradientNoise3(p * 21.0, 422u) * keptAt(0.05, pixel);
  let tips = gradientNoise3(p * 95.0, 423u) * keptAt(0.012, pixel);
  let hue = gradientNoise3(p * 3.4, 424u);
  return paint * vec3f(1.0 + 0.5 * hue, 1.0 + 0.22 * hue, 1.0) * (1.0 + 0.55 * clumps + 0.75 * tips);
}

fn mossOver(albedo: vec3f, p: vec3f, n: vec3f, hollow: f32, trodden: f32, pixel: f32) -> vec3f {
  let ragged = 0.22 * gradientNoise3(p * 9.0, 425u) * keptAt(0.11, pixel) + 0.12 * gradientNoise3(p * 34.0, 426u) * keptAt(0.03, pixel);
  let grown = smoothstep(0.22, 0.46, mossiness(p) + 1.5 * ragged + 0.3 * hollow + 0.1 * n.y - 0.1 - trodden) * step(-0.2, n.y);
  return mix(albedo, mossPaint(p, vec3f(0.052, 0.078, 0.018), pixel), 0.88 * grown);
}
`;

export const mossInStrokesWgsl = ({ dampMetres, share, paint }: { readonly dampMetres: number; readonly share: number; readonly paint: string }): string => `
fn mossed(stone: vec3f, p: vec3f, facingUp: f32, crack: f32, brushed: f32) -> vec3f {
  let broad = grainAt(p * 0.55, 62u);
  let clumps = grainAt(p * 5.2, 74u) * 0.6 + grainAt(p * 13.0, 75u) * 0.4;
  let damp = 1.0 - smoothstep(0.2, ${f(dampMetres)}, p.y);
  let settles = max(facingUp, 0.0);
  let held = broad + 0.05 * settles + 0.42 * crack * smoothstep(0.35, 0.65, broad) + 0.24 * damp * (1.0 - 0.6 * settles) + 0.5 * (clumps - 0.5) - 0.02 * max(p.y - 1.0, 0.0);
  let cover = smoothstep(0.66, 0.74, held) * step(-0.2, p.y);
  let rim = 1.0 - smoothstep(0.7, 0.86, held);
  let cushion = ${paint} * vec3f(0.82, 0.86, 0.9) * (0.4 + 0.8 * clumps + 0.25 * brushed);
  let mossy = mix(cushion, ${paint} * vec3f(1.2, 1.12, 0.7), rim * 0.6);
  let shade = 1.0 - 0.3 * smoothstep(0.58, 0.66, held) * (1.0 - cover);
  return mix(stone * shade, mossy, cover * ${f(share)});
}
`;

export const MOSS_ON_STONES_WGSL = `
fn mossOnStones(takes: f32, rich: f32, p: vec3f, n: vec3f, wide: f32) -> f32 {
  let leans = ${f(M.belowTakes)} * (1.0 - clamp(p.y / ${f(M.until)}, 0.0, 1.0)) + ${f(M.upTakes)} * n.y + ${f(M.richTakes)} * rich;
  let share = ${f(1 - M.byPaint)} + ${f(M.byPaint)} * takes;
  if (takes <= 0.0 || share * (${f(M.highest)} + leans) <= ${f(M.from[0])}) {
    return 0.0;
  }
  let frays = stillSeen(${f(M.metres / 9)}, wide);
  var patchy = grainAt(p / ${f(M.metres)});
  if (frays > 0.0) {
    patchy += ${f(M.frays)} * frays * (grainAt(p * ${f(4.3 / M.metres)}) - 0.5);
  }
  return smoothstep(${M.from.map(f).join(', ')}, share * (patchy + leans));
}
`;
