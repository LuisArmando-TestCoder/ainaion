/** @central The colour that distance gives to land. Every ridge farther away is one step flatter and one step nearer to the sky: first a deep cool tone, then a middle one, then the paleness of the horizon, so hills stand before one another like sheets of paper. There is one set of three for the day and one for a low sun, whose last tone is gold on the side of the sun and lilac across from it; by night the far land belongs to night-sight.ts. The air pools in the valleys, so the foot of a hill is paler than its crest, and the lowest sky wears the last tone too, so the last ridge never ends in an edge. Each planet gives its own DistanceAir in its recipe, in its own metres; air-march.wgsl.ts lays it before the land. `distanceHides` is the twin of the share that is hidden. */
import type { Tint } from './planet-sky.ts';

export interface Ridges {
  readonly first: Tint;
  readonly middle: Tint;
}

export interface DistanceAir {
  readonly metres: number;
  readonly grows: number;
  readonly most: number;
  readonly pools: { readonly share: number; readonly over: number; readonly tall: number };
  readonly day: Ridges & { readonly last: Tint };
  readonly lowSun: Ridges & { readonly last: { readonly sunward: Tint; readonly across: Tint } };
  readonly sunward: number;
  readonly sky: { readonly share: number; readonly rises: number };
}

export const DISTANCE_TONES = { toMiddle: [0.1, 0.55], toLast: [0.6, 1], sunNarrows: 2.5, darkens: [-0.3, 0.02], leaves: [-0.3, -0.1] } as const;

export function distanceHides({ metres, grows, most, pools }: DistanceAir, away: number, over: number): number {
  const pooled = away * (1 + pools.share * Math.exp(-Math.max(over - pools.over, 0) / pools.tall));
  return most * (1 - Math.exp(-((pooled / metres) ** grows)));
}

const f = (value: number): string => value.toFixed(4);
const rgb = (tint: readonly number[]): string => `vec3f(${tint.map(f).join(', ')})`;
const T = DISTANCE_TONES;

export const distanceAirWgsl = ({ metres, grows, most, pools, day, lowSun, sunward, sky }: DistanceAir, metresShare: number): string => `
fn distanceDay(up: vec3f, sun: vec3f) -> f32 {
  return smoothstep(${T.darkens.map(f).join(', ')}, dot(up, sun));
}

fn distanceStays(up: vec3f, sun: vec3f) -> f32 {
  return smoothstep(${T.leaves.map(f).join(', ')}, dot(up, sun));
}

fn distanceSunside(toward: vec3f, up: vec3f, sun: vec3f) -> f32 {
  let level = toward - up * dot(toward, up);
  let sunLevel = sun - up * dot(sun, up);
  let facing = 0.5 + 0.5 * dot(level, sunLevel) / (max(length(level), 1e-3) * max(length(sunLevel), 0.15));
  return pow(max(facing, 0.0), ${f(T.sunNarrows)});
}

fn lastTone(sunside: f32, low: f32) -> vec3f {
  return mix(${rgb(day.last)}, mix(${rgb(lowSun.last.across)}, ${rgb(lowSun.last.sunward)}, sunside), low);
}

fn distanceAir(toward: vec3f, up: vec3f, sun: vec3f, reach: f32, over: f32, low: f32) -> Air {
  let pooled = reach * (1.0 + ${f(pools.share)} * exp(-max(over - ${f(pools.over * metresShare)}, 0.0) / ${f(pools.tall * metresShare)}));
  let share = 1.0 - exp(-pow(pooled / ${f(metres * metresShare)}, ${f(grows)}));
  let sunside = distanceSunside(toward, up, sun);
  let first = mix(${rgb(day.first)}, ${rgb(lowSun.first)}, low);
  let middle = mix(${rgb(day.middle)}, ${rgb(lowSun.middle)}, low) * (1.0 + ${f(sunward)} * sunside);
  let tone = mix(mix(first, middle, smoothstep(${T.toMiddle.map(f).join(', ')}, share)), lastTone(sunside, low), smoothstep(${T.toLast.map(f).join(', ')}, share));
  let hides = share * ${f(most)} * distanceStays(up, sun);
  return Air(tone * distanceDay(up, sun) * hides, vec3f(1.0 - hides));
}

fn lowSkyInDistance(sky: vec3f, toward: vec3f, up: vec3f, sun: vec3f, low: f32) -> vec3f {
  let light = distanceDay(up, sun);
  let share = ${f(sky.share)} * exp(-max(dot(toward, up), 0.0) / ${f(sky.rises)}) * distanceStays(up, sun);
  return mix(sky, lastTone(distanceSunside(toward, up, sun), low) * light, share);
}
`;
