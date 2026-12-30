/** @central What makes land read as grown and not as painted, from the air as from a hill. A material is a grammar of bands (material-grammar.wgsl.ts); this is the same thought at the size of a country, where a band is a crowd of plants: round heads with dark gaps between them, each leaning into the sun or away from it. `growthOn` finds all bands at a spot once, `woven` lets one colour of the land pass into another along those very heads, so a border is made of clumps that stand among the neighbour's and never of a blur, `growthLight` is the sun on them and the dark between them, and `scrubOn` how a slope wears a darker growth than a crest. A band shows only while a pixel is narrower than its heads and settles into its mean before that. `like` says what a band was drawn from. A planet names its bands in its meadow; one without them keeps its soft patches, and this costs it nothing. */
import { gradientNoise3 } from '../world/noise.ts';
import { f, vec3 } from '../math/wgsl-values.ts';
import { smoothstep } from '../math/smoothstep.ts';

export interface GrowthBand {
  readonly name: string;
  readonly like: string;
  readonly metres: number;
  readonly stands: number;
  readonly weighs: number;
}

export interface LandGrowth {
  readonly bands: readonly [GrowthBand, GrowthBand, GrowthBand];
  readonly gaps: number;
  readonly scrub: { readonly like: string; readonly steepness: readonly [number, number]; readonly tint: readonly [number, number, number] };
}

export const WEAVE = { soft: 0.16, whole: 0.002, crisp: 0.75, spread: 0.27, reach: 2.05, salt: 880, meanHead: 0.264, round: 0.12, lowestSun: 0.35, light: [0.42, 1.5] } as const;

export function weaveAt(p: readonly [number, number, number], { bands }: LandGrowth, seed: number): number {
  const high = bands.reduce((sum, { metres, weighs }, band) => sum + weighs * gradientNoise3(p[0] / metres, p[1] / metres, p[2] / metres, seed + WEAVE.salt + band), 0);
  return smoothstep(-WEAVE.reach, WEAVE.reach, high / (WEAVE.spread * Math.hypot(...bands.map(({ weighs }) => weighs))));
}

export function woven(share: number, weave: number): number {
  const edge = WEAVE.whole + (1 - 2 * WEAVE.whole) * weave;
  const soft = Math.max(4 * WEAVE.soft * share * (1 - share), WEAVE.whole / 2);
  return share + (smoothstep(edge - soft, edge + soft, share) - share) * WEAVE.crisp;
}

const GROWTH_WGSL = `
struct Growth {
  weave: f32,
  seen: f32,
  heads: f32,
  climbs: vec3f,
}

fn woven(share: f32, grown: Growth) -> f32 {
  let edge = mix(${f(WEAVE.whole)}, ${f(1 - WEAVE.whole)}, grown.weave);
  let soft = max(${f(4 * WEAVE.soft)} * share * (1.0 - share), ${f(WEAVE.whole / 2)});
  return mix(share, smoothstep(edge - soft, edge + soft, share), ${f(WEAVE.crisp)} * grown.seen);
}
`;

const BARE_WGSL = `
fn growthOn(p: vec3f, shown: vec3f) -> Growth {
  return Growth(0.5, 0.0, 0.0, vec3f(0.0));
}
`;

const grownWgsl = ({ bands }: LandGrowth): string => `
fn growthOn(p: vec3f, shown: vec3f) -> Growth {
  if (shown.x <= 0.0) {
    return Growth(0.5, 0.0, 0.0, vec3f(0.0));
  }
  var high = 0.0;
  var heads = 0.0;
  var climbs = vec3f(0.0);
${bands.map(({ metres, stands, weighs }, band) => `  if (shown[${band}] > 0.0) {
    let found = gradientNoiseDerivative3(p * ${f(1 / metres)}, SEED + ${WEAVE.salt + band}u);
    let head = length(vec2f(found.x, ${f(WEAVE.round)}));
    high += shown[${band}] * ${f(weighs)} * found.x;
    heads += shown[${band}] * ${f(weighs)} * (head / ${f(WEAVE.meanHead)} - 1.0);
    climbs += shown[${band}] * ${f(stands / metres)} * found.x / head * found.yzw;
  }`).join('\n')}
  let spread = ${f(WEAVE.spread)} * max(length(shown * vec3f(${bands.map(({ weighs }) => f(weighs)).join(', ')})), 1e-3);
  return Growth(smoothstep(${f(-WEAVE.reach)}, ${f(WEAVE.reach)}, high / spread), shown.x, heads, climbs);
}
`;

export const landGrowthWgsl = (growth: LandGrowth | undefined): string => `${GROWTH_WGSL}${growth ? grownWgsl(growth) : BARE_WGSL}`;

export const growthLightWgsl = (growth: LandGrowth | undefined): string => growth ? `
fn growthShown(metresPerPixel: f32) -> vec3f {
  return vec3f(${growth.bands.map(({ metres }) => `stillSeen(${f(metres)}, metresPerPixel)`).join(', ')});
}

fn growthLight(grown: Growth, up: vec3f, sun: vec3f) -> f32 {
  let height = dot(sun, up);
  let sunward = (sun - up * height) / max(height, ${f(WEAVE.lowestSun)}) * smoothstep(-0.05, 0.1, height);
  return clamp(1.0 + ${f(growth.gaps)} * grown.heads - dot(grown.climbs, sunward), ${f(WEAVE.light[0])}, ${f(WEAVE.light[1])});
}

fn scrubOn(steepness: f32, grown: Growth) -> vec3f {
  return mix(vec3f(1.0), ${vec3([...growth.scrub.tint])}, woven(smoothstep(${growth.scrub.steepness.map(f).join(', ')}, steepness), grown));
}
` : `
fn growthShown(metresPerPixel: f32) -> vec3f {
  return vec3f(0.0);
}

fn growthLight(grown: Growth, up: vec3f, sun: vec3f) -> f32 {
  return 1.0;
}

fn scrubOn(steepness: f32, grown: Growth) -> vec3f {
  return vec3f(1.0);
}
`;
