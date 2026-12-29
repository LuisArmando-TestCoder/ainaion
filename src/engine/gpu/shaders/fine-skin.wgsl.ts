/** @central Draws the skin of the roots finer than it is kept, near the eye, so no wall, bank or roof shows its flat triangles. Every kept triangle is laid out as a patch of small ones. A patch is bent into the round shape its corners ask for, then pushed in and out by the broad relief of cave-ground, the same relief the pixels are shaded with. Farther out a patch slides onto a coarser one before it is swapped, and comes to rest on the kept triangle before it is drawn plain, so no swap is ever seen and no crack opens. Corners of a patch that the coarser one lacks lie half way between two that it has. */
import { f } from './wgsl-values.ts';

export const FINE_SKIN = { levels: [{ pieces: 8, settles: [5, 9] }, { pieces: 4, settles: [17, 25] }, { pieces: 2, settles: [42, 56] }], relief: [16, 25], rounds: 0.65, spacing: [0.22, 0.44] } as const;
export const SKIN_GIVES = 1.2;

const S = FINE_SKIN;
const [FINEST, , COARSEST] = S.levels;
const range = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;

export const FINE_SKIN_WGSL = `
@group(1) @binding(0) var<storage, read> skinWords: array<u32>;
@group(1) @binding(1) var<storage, read> skinTriangles: array<u32>;

struct SkinCorner {
  at: vec3f,
  normal: vec4f,
  knows: vec4f,
}

struct SkinPatch {
  one: SkinCorner,
  other: SkinCorner,
  third: SkinCorner,
}

struct SkinSpot {
  flat: SkinCorner,
  pushed: vec3f,
}

fn skinCorner(which: u32) -> SkinCorner {
  let first = skinTriangles[which] * 5u;
  return SkinCorner(vec3f(bitcast<f32>(skinWords[first]), bitcast<f32>(skinWords[first + 1u]), bitcast<f32>(skinWords[first + 2u])), unpack4x8snorm(skinWords[first + 3u]), unpack4x8unorm(skinWords[first + 4u]));
}

fn reliefShown(away: f32) -> f32 {
  return 1.0 - smoothstep(${range(S.relief)}, away);
}

fn settledShare(pieces: u32, away: f32) -> f32 {
  switch pieces {
${S.levels.slice(0, -1).map(({ pieces, settles }) => `    case ${pieces}u: { return smoothstep(${range(settles)}, away); }`).join('\n')}
    default: { return 0.0; }
  }
}

fn roundedBy(at: vec3f, corner: SkinCorner) -> vec3f {
  return at - dot(at - corner.at, corner.normal.xyz) * corner.normal.xyz;
}

fn skinSpot(patch_: SkinPatch, share: vec3f) -> SkinSpot {
  let at = patch_.one.at * share.x + patch_.other.at * share.y + patch_.third.at * share.z;
  let normal = patch_.one.normal * share.x + patch_.other.normal * share.y + patch_.third.normal * share.z;
  let knows = patch_.one.knows * share.x + patch_.other.knows * share.y + patch_.third.knows * share.z;
  let away = distance(at, roots.eye.xyz);
  let rounds = min(knows.z * 3.0, 1.0) * (1.0 - smoothstep(${range(COARSEST.settles)}, away));
  if (rounds <= 0.0) {
    return SkinSpot(SkinCorner(at, normal, knows), at);
  }
  let rounded = roundedBy(at, patch_.one) * share.x + roundedBy(at, patch_.other) * share.y + roundedBy(at, patch_.third) * share.z;
  let bent = mix(at, rounded, ${f(S.rounds)} * rounds);
  let gives = knows.z * reliefShown(away);
  if (gives <= 0.0) {
    return SkinSpot(SkinCorner(bent, normal, knows), bent);
  }
  let smoothed = normalize(normal.xyz);
  let spacing = mix(${range(S.spacing)}, smoothstep(${range(FINEST.settles)}, away));
  return SkinSpot(SkinCorner(bent, normal, knows), bent + smoothed * broadRelief(bent, smoothed, spacing).high * gives);
}

fn finelyAt(step: vec4u, triangle: u32) -> SkinSpot {
  let patch_ = SkinPatch(skinCorner(triangle * 3u), skinCorner(triangle * 3u + 1u), skinCorner(triangle * 3u + 2u));
  let pieces = f32(step.w);
  let share = vec3f(step.xyz) / pieces;
  var spot = skinSpot(patch_, share);
  let odd = step.xyz & vec3u(1u);
  if (any(odd == vec3u(1u))) {
    let settled = settledShare(step.w, distance(patch_.one.at * share.x + patch_.other.at * share.y + patch_.third.at * share.z, roots.eye.xyz));
    if (settled > 0.0) {
      let aside = select(vec3f(0.0, 1.0, -1.0), select(vec3f(1.0, 0.0, -1.0), vec3f(1.0, -1.0, 0.0), odd.y == 1u), odd.x == 1u) / pieces;
      let before = skinSpot(patch_, share - aside);
      let after = skinSpot(patch_, share + aside);
      spot.pushed = mix(spot.pushed, 0.5 * (before.pushed + after.pushed), settled);
      spot.flat.at = mix(spot.flat.at, 0.5 * (before.flat.at + after.flat.at), settled);
    }
  }
  return spot;
}
`;
