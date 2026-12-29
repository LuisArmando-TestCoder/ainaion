/** @central Draws any mesh finer than it is kept, near the eye, so none shows its flat triangles. Every kept triangle is laid out as a patch of small ones. A patch is bent into the round shape its corners ask for, then pushed in and out by the relief it is given, the same relief the pixels should be shaded with. Farther out a patch slides onto a coarser one before it is swapped, and comes to rest on the kept triangle before it is drawn plain, so no swap is ever seen and no crack opens. Corners of a patch that the coarser one lacks lie half way between two that it has. The mesh keeps a place, a normal and four shares for each corner, and its third share says how far it may give way there. */
import { f } from '../math/wgsl-values.ts';

type Range = readonly [from: number, to: number];

export interface FineSkinLook {
  readonly levels: readonly { readonly pieces: number; readonly settles: Range }[];
  readonly relief: Range;
  readonly rounds: number;
  readonly spacing: Range;
}

export interface FineSkinSetting {
  readonly eye: string;
  readonly relief: string;
  readonly group: number;
}

const range = ([from, to]: Range): string => `${f(from)}, ${f(to)}`;

export function fineSkinWgsl(look: FineSkinLook, { eye, relief, group }: FineSkinSetting): string {
  const [finest, coarsest] = [look.levels[0]!, look.levels.at(-1)!];
  return `
@group(${group}) @binding(0) var<storage, read> skinWords: array<u32>;
@group(${group}) @binding(1) var<storage, read> skinTriangles: array<u32>;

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
  return 1.0 - smoothstep(${range(look.relief)}, away);
}

fn settledShare(pieces: u32, away: f32) -> f32 {
  switch pieces {
${look.levels.slice(0, -1).map(({ pieces, settles }) => `    case ${pieces}u: { return smoothstep(${range(settles)}, away); }`).join('\n')}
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
  let away = distance(at, ${eye});
  let rounds = min(knows.z * 3.0, 1.0) * (1.0 - smoothstep(${range(coarsest.settles)}, away));
  if (rounds <= 0.0) {
    return SkinSpot(SkinCorner(at, normal, knows), at);
  }
  let rounded = roundedBy(at, patch_.one) * share.x + roundedBy(at, patch_.other) * share.y + roundedBy(at, patch_.third) * share.z;
  let bent = mix(at, rounded, ${f(look.rounds)} * rounds);
  let gives = knows.z * reliefShown(away);
  if (gives <= 0.0) {
    return SkinSpot(SkinCorner(bent, normal, knows), bent);
  }
  let smoothed = normalize(normal.xyz);
  let spacing = mix(${range(look.spacing)}, smoothstep(${range(finest.settles)}, away));
  return SkinSpot(SkinCorner(bent, normal, knows), bent + smoothed * ${relief}(bent, smoothed, spacing).high * gives);
}

fn finelyAt(step: vec4u, triangle: u32) -> SkinSpot {
  let patch_ = SkinPatch(skinCorner(triangle * 3u), skinCorner(triangle * 3u + 1u), skinCorner(triangle * 3u + 2u));
  let pieces = f32(step.w);
  let share = vec3f(step.xyz) / pieces;
  var spot = skinSpot(patch_, share);
  let odd = step.xyz & vec3u(1u);
  if (any(odd == vec3u(1u))) {
    let settled = settledShare(step.w, distance(patch_.one.at * share.x + patch_.other.at * share.y + patch_.third.at * share.z, ${eye}));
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
}
