/** @central How the shaders read sods (mesh/strewn/sods.ts). Every thread of the scatter takes one sod out of the runs that lie round the walker, SOWN_RUNS, and a sod gives a foot to so many blades along each of its sides as its layer has room for: `sodSide`. `footOn` lays a foot on the leaning ground of its sod, a little deeper the farther it stands from the middle, since the ground may round away. The ball that the lattice lies on comes with the runs, by its axes and its radius, so sods lie anywhere, whichever way their ground is turned. */
import { SODS } from '../../mesh/strewn/sods.ts';
import type { GrassLayer } from '../../world/grass-field.ts';
import { ROOTED } from '../../world/rooted.ts';
import { f } from './wgsl-values.ts';

const RUN_ROWS = 1000;
const FIRST_BITS = 24;

export const MOST_RUNS = RUN_ROWS * 4;
export const packedRun = ({ first, count }: { readonly first: number; readonly count: number }): number => (first | (count << FIRST_BITS)) >>> 0;
export const sodSide = ({ spacing }: Pick<GrassLayer, 'spacing'>): number => Math.max(1, Math.round(SODS.metres / spacing));

export const SOWN_RUNS = {
  bytes: 80 + RUN_ROWS * 16,
  runsAt: 80,
  wgsl: `
struct GrassParams {
  reference: vec4f,
  up: vec4f,
  across: vec4f,
  inward: vec4f,
  lens: vec4f,
  runs: array<vec4u, ${RUN_ROWS}>,
}
`,
} as const;

export const SOD_STRUCT_WGSL = `
struct Sod {
  at: vec3f,
  tall: f32,
  ground: u32,
  grows: f32,
  light: f32,
  seed: u32,
}
`;

export const SOD_WGSL = `
${SOD_STRUCT_WGSL}
@group(2) @binding(0) var<storage, read> sods: array<Sod>;

fn sownSod(thread: u32) -> Sod {
  let run = params.runs[thread / ${4 * SODS.run}u][(thread / ${SODS.run}u) % 4u];
  let own = thread % ${SODS.run}u;
  if (own >= (run >> ${FIRST_BITS}u)) {
    return Sod();
  }
  return sods[(run & ${2 ** FIRST_BITS - 1}u) + own];
}

fn leanOf(sod: Sod) -> vec3f {
  let level = unpack2x16snorm(sod.ground);
  return vec3f(level.x, sqrt(max(1.0 - dot(level, level), 0.01)), level.y);
}

fn onBall(at: vec3f) -> vec3f {
  return normalize(params.up.xyz * params.up.w + params.across.xyz * at.x + params.inward.xyz * at.z) * (params.up.w + at.y);
}

fn turnedOut(foot: vec3f, lean: vec3f) -> vec3f {
  let up = normalize(foot);
  let across = normalize(params.across.xyz - up * dot(params.across.xyz, up));
  let inward = normalize(params.inward.xyz - up * dot(params.inward.xyz, up));
  return normalize(across * lean.x + up * lean.y + inward * lean.z);
}

fn footOn(sod: Sod, lean: vec3f, part: vec2f) -> vec3f {
  let aside = part * ${f(SODS.metres)};
  return onBall(sod.at + vec3f(aside.x, -dot(lean.xz, aside) / lean.y - ${f(ROOTED.rounds)} * length(aside), aside.y));
}
`;
