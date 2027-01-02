/** @central The night of every planet, in one place. After the sun only the sky gives light: a planet tells in its recipe what its dark sky glows like (`night`, a NightAir), and everything else follows from that. What falls on the land is the glow of that sky summed over the whole of it (`nightFall`), and every pass reads it as `frame.nightLight`: land, leaves, water, walls, clouds, fog and mist only give back what falls on them, so whatever no lamp reaches goes close to black. Between sunset and night the high air still holds a deep blue (`blueHour`). `nightHeaven` is the glow itself, drawn behind the clouds, which therefore stand dark before it. `atMidnight` is how an eye in the dark sees: all but blind to red and poor in hue until something is bright or warm enough, such as a lamp, a window or a firefly. From a mountain one sees the sun for longer, so night waits there. Lamps, windows and living lights are light sources of their own; no pass adds a light of the night (lint rule one-night). */
import { smoothstep } from '../math/smoothstep.ts';
import { add, dot, length, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Tint } from './planet-sky.ts';
import { SKY_FRAME } from './sky.ts';

export const NIGHT_LIGHT = {
  rods: [0.062, 0.608, 0.33],
  silver: [0.5, 0.92, 1.5],
  hueLeft: 0.35,
  eyesOpen: 2.2,
  hueReturns: [0.006, 0.03],
  warmthCounts: 1.6,
  sunIsDown: 0.08,
  sunIsDeep: 0.26,
  waitsForHorizon: 0.6,
  middle: { nears: [0.5, 0.88], sunk: [0.05, 0.2], pastHorizon: [-0.05, 0.03] },
  blueHour: { comes: [0.05, 0.16], goes: [0.19, 0.32], falls: 0.3, lower: 1.35 },
  moonOnWalls: 1.6,
  glowsInDust: 2.2,
} as const;

const BRIGHTNESS: Tint = [0.2126, 0.7152, 0.0722];

export interface NightAir {
  readonly zenith: Tint;
  readonly blueHour: Tint;
  readonly horizon: Tint;
  readonly horizonFalls: number;
  readonly underGiant: number;
  readonly far: { readonly metres: number; readonly most: number };
  readonly leavesAloft: readonly [number, number];
}

export interface StandsOver {
  readonly metresUp: number;
  readonly radius: number;
}

export interface NightLight {
  readonly falls: Tint;
  readonly strength: number;
  readonly blueHour: number;
  readonly toward: Vec3;
}

const horizonDips = ({ metresUp, radius }: StandsOver): number => Math.sqrt((2 * Math.max(metresUp, 0)) / radius);

const sunkBelow = (up: Vec3, sun: Vec3, stands: StandsOver): number => -dot(up, sun) - NIGHT_LIGHT.waitsForHorizon * horizonDips(stands);
const staysUnder = ({ leavesAloft }: NightAir, { metresUp }: StandsOver): number => 1 - smoothstep(...leavesAloft, metresUp);

function nearnessToMidnight(up: Vec3, sun: Vec3): number {
  const [here, there] = [tangentPart(up, SKY_FRAME.axis), tangentPart(sun, SKY_FRAME.axis)];
  return -dot(here, there) / Math.max(1e-6, length(here) * length(there));
}

function middleOfNight(up: Vec3, sun: Vec3, stands: StandsOver): number {
  const { nears, sunk, pastHorizon } = NIGHT_LIGHT.middle;
  return smoothstep(...nears, nearnessToMidnight(up, sun)) * smoothstep(...sunk, -dot(up, sun)) * smoothstep(...pastHorizon, sunkBelow(up, sun, stands));
}

export function nightStrength(night: NightAir, up: Vec3, sun: Vec3, stands: StandsOver): number {
  const deep = smoothstep(NIGHT_LIGHT.sunIsDown, NIGHT_LIGHT.sunIsDeep, sunkBelow(up, sun, stands));
  return Math.max(deep, middleOfNight(up, sun, stands)) * staysUnder(night, stands);
}

export function blueHourAt(night: NightAir, up: Vec3, sun: Vec3, stands: StandsOver): number {
  const { comes, goes } = NIGHT_LIGHT.blueHour;
  const sunk = sunkBelow(up, sun, stands);
  const gone = Math.max(smoothstep(...goes, sunk), middleOfNight(up, sun, stands));
  return smoothstep(...comes, sunk) * (1 - gone) * staysUnder(night, stands);
}

export function nightFall({ zenith, horizon, horizonFalls }: NightAir): Tint {
  const horizonCounts = 2 * horizonFalls * horizonFalls * (1 - Math.exp(-1 / horizonFalls) * (1 + 1 / horizonFalls));
  const falls = (channel: number): number => zenith[channel]! + (horizon[channel]! - zenith[channel]!) * horizonCounts;
  return [falls(0), falls(1), falls(2)];
}

export const nightShare = (night: NightAir): number => dot(nightFall(night), BRIGHTNESS);

export function nightOver(night: NightAir, eye: Vec3, sun: Vec3, stands: StandsOver, { giant, share }: { readonly giant: Vec3; readonly share: number }): NightLight {
  const up = normalize(eye);
  const blueHour = blueHourAt(night, up, sun, stands) * share;
  return { falls: add(nightFall(night), scale(night.blueHour, blueHour * NIGHT_LIGHT.blueHour.falls)), strength: nightStrength(night, up, sun, stands) * share, blueHour, toward: normalize(tangentPart(giant, up)) };
}

export function hueKept([red, green, blue]: Tint): number {
  return smoothstep(...NIGHT_LIGHT.hueReturns, dot([red, green, blue], BRIGHTNESS) + Math.max(red - blue, 0) * NIGHT_LIGHT.warmthCounts);
}

const f = (value: number): string => value.toFixed(5);
const listed = (values: readonly number[]): string => values.map(f).join(', ');

export const MOON_GLIMMER = '(frame.nightLight.rgb * frame.nightLight.w)';
export const NIGHT_HOLDS = 'frame.nightLight.w';
export const SUN_LEFT_ALOFT = '(1.0 - frame.nightLight.w)';

export const nightWgsl = ({ zenith, horizon, horizonFalls, underGiant, blueHour, far }: NightAir): string => `
fn nightHeaven(direction: vec3f) -> vec3f {
  let up = normalize(frame.camera.xyz);
  let rise = dot(direction, up);
  let level = direction - up * rise;
  let facing = 0.5 + 0.5 * dot(level, frame.nightToward.xyz) / max(length(level), 1e-3);
  let low = vec3f(${listed(horizon)}) * (1.0 + ${f(underGiant)} * facing * facing);
  let lowness = exp(-max(rise, 0.0) / ${f(horizonFalls)});
  let blue = vec3f(${listed(blueHour)}) * mix(1.0, ${f(NIGHT_LIGHT.blueHour.lower)}, lowness) * frame.nightToward.w;
  return mix(vec3f(${listed(zenith)}), low, lowness) * frame.nightLight.w + blue;
}

fn atMidnight(color: vec3f, direction: vec3f, metres: f32, isSky: bool) -> vec3f {
  let strength = frame.nightLight.w;
  if (strength <= 0.0 || isSky) {
    return color;
  }
  let bright = dot(color, vec3f(${listed(BRIGHTNESS)}));
  let warm = max(color.r - color.b, 0.0) * ${f(NIGHT_LIGHT.warmthCounts)};
  let silver = mix(vec3f(${listed(NIGHT_LIGHT.silver)}) * dot(color, vec3f(${listed(NIGHT_LIGHT.rods)})), color, ${f(NIGHT_LIGHT.hueLeft)});
  let seen = mix(silver * ${f(NIGHT_LIGHT.eyesOpen)}, color, smoothstep(${listed(NIGHT_LIGHT.hueReturns)}, bright + warm));
  let up = normalize(frame.camera.xyz);
  let level = direction - up * max(dot(direction, up), 0.0);
  let fades = ${f(far.most)} * (1.0 - exp(-metres / ${f(far.metres)}));
  return mix(color, mix(seen, nightHeaven(normalize(level)) , fades), strength);
}
`;
