/** @central Melts palettes into each other. Every paint follows the role it plays in its home palette (dominant, support, accent, light, dark): as another state of the day or a neighbouring biome takes over, the paint moves in OKLab by the same step that role takes, so it keeps its own character while the ruling palette changes around it. */
import { fromOklab, toOklab, type Colour } from './colour.ts';
import { DAY_STATE_WGSL, type StateShares } from './day-state.ts';
import { ROLE_NAMES } from './palette-harmony.ts';
import { DAY_STATES, FLORA_BIOMES, paintOf, rulingRoles, type FloraBiome } from './palettes.ts';

export const PALETTE_BLEND = {
  follows: 0.8,
} as const;

export type BiomeShares = Readonly<Record<FloraBiome, number>>;

const DAY = DAY_STATES.indexOf('day');
const apart = (a: Colour, b: Colour): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const add = (a: Colour, b: Colour, share: number): Colour => [a[0] + b[0] * share, a[1] + b[1] * share, a[2] + b[2] * share];

const RULERS: readonly Colour[] = FLORA_BIOMES.flatMap((biome) => DAY_STATES.flatMap((state) => ROLE_NAMES.map((role) => toOklab(rulingRoles(biome, state)[role]))));

export function rulerLab(biome: FloraBiome, state: number, role: number): Colour {
  return RULERS[(FLORA_BIOMES.indexOf(biome) * DAY_STATES.length + state) * ROLE_NAMES.length + role]!;
}

export function roleOf(biome: FloraBiome, lit: Colour): number {
  const lab = toOklab(lit);
  const distances = ROLE_NAMES.map((_, role) => apart(lab, rulerLab(biome, DAY, role)));
  return distances.indexOf(Math.min(...distances));
}

export function ruledLab(role: number, biomes: BiomeShares, states: StateShares): Colour {
  return FLORA_BIOMES.reduce<Colour>((sum, biome) => states.reduce<Colour>((inner, share, state) => add(inner, rulerLab(biome, state, role), share * biomes[biome]), sum), [0, 0, 0]);
}

export function meltedPaint(home: FloraBiome, lit: Colour, biomes: BiomeShares, states: StateShares): Colour {
  const role = roleOf(home, lit);
  const step = add(ruledLab(role, biomes, states), rulerLab(home, DAY, role), -1);
  return fromOklab(add(toOklab(lit), step, PALETTE_BLEND.follows));
}

export function meltedPaintNamed(home: FloraBiome, paint: string, biomes: BiomeShares, states: StateShares): Colour {
  return meltedPaint(home, paintOf(home, paint).lit, biomes, states);
}

const f = (value: number): string => value.toFixed(4);

export const PALETTE_BLEND_WGSL = `
${DAY_STATE_WGSL}
const RULER_ROLES = ${ROLE_NAMES.length}u;
const RULER_STATES = ${DAY_STATES.length}u;
const RULER_DAY = ${DAY}u;
const PALETTE_FOLLOWS = ${f(PALETTE_BLEND.follows)};
const RULERS = array<vec3f, ${RULERS.length}>(
  ${RULERS.map((lab) => `vec3f(${lab.map(f).join(', ')})`).join(',\n  ')}
);

fn rulerLab(biome: u32, state: u32, role: u32) -> vec3f {
  return RULERS[(biome * RULER_STATES + state) * RULER_ROLES + role];
}

fn ruledThroughDay(biome: u32, role: u32, states: vec4f) -> vec3f {
  return rulerLab(biome, 0u, role) * states.x + rulerLab(biome, 1u, role) * states.y + rulerLab(biome, 2u, role) * states.z + rulerLab(biome, 3u, role) * states.w;
}

fn paletteStep(home: u32, neighbour: u32, neighbourShare: f32, role: u32, states: vec4f) -> vec3f {
  let ruled = mix(ruledThroughDay(home, role, states), ruledThroughDay(neighbour, role, states), neighbourShare);
  return (ruled - rulerLab(home, RULER_DAY, role)) * PALETTE_FOLLOWS;
}

fn linearOfOklab(lab: vec3f) -> vec3f {
  let l = pow(max(lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z, 0.0), 3.0);
  let m = pow(max(lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z, 0.0), 3.0);
  let s = pow(max(lab.x - 0.0894841775 * lab.y - 1.291485548 * lab.z, 0.0), 3.0);
  return clamp(vec3f(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), vec3f(0.0), vec3f(1.0));
}
`;
