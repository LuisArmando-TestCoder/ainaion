/** @central Sunlight made visible by a whale. Below each whale a beam runs away from the sun, as wide as the whale needs. Dust from its nebula hangs in the beam and catches the light, except where the whale's own body stands in the way, so rays stream around its fins and move as it swims. SUN_RAYS holds every knob; `strength: 0` turns the rays off for good. `beamOf` gives one whale's beam, `beamShows` how much of it a viewer gets, `beforeSun` how squarely a whale stands in front of the sun for that viewer, and `nextCrossing` the next time and place where a whale swims in front of the sun. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { waterDepthAt } from './places.ts';
import type { Planet } from './planet.ts';
import { type Whale, whaleAt, type WhalePose, WHALES } from './space-whale.ts';
import { sunDirection } from './sky.ts';
import { PLANET } from './terrain-params.ts';

export const SUN_RAYS = {
  strength: 1,
  halfWidth: 0.64,
  steps: 22,
  scatterSteps: 0.7,
  mostLengths: 5,
  dust: 0.011,
  dustSettlesMetres: 95,
  shade: 0.007,
  phase: 0.72,
  aside: 0.03,
  streaks: 0.95,
  streaksDrawnOut: 0.25,
  between: 0.05,
  colour: [1, 0.8, 0.52],
  streakDrift: 0.006,
  blurs: 0.035,
  shownWithin: [1.6, 4.2],
  shadeCells: 160,
} as const;

export const CROSSING = { lookAside: 0.22, lookAbove: 0.14, coveredBy: [0.4, 0.9], horizon: [-0.08, 0.02], sunUp: [0.36, 0.62], leadSeconds: 9, everySeconds: 2, withinSeconds: 2880, dryMetres: 1.5 } as const;

export interface Beam {
  readonly from: Vec3;
  readonly aside: Vec3;
  readonly across: Vec3;
}

export function beamOf(whale: Whale, seconds: number, sun: Vec3): Beam {
  const { at, heading, back } = whaleAt(whale, seconds);
  const level = tangentPart(heading, sun);
  const aside = normalize(length(level) > 0.05 ? level : tangentPart(back, sun));
  return { from: at, aside, across: cross(sun, aside) };
}

export function beamShows(whale: Whale, { from }: Beam, sun: Vec3, eye: Vec3): number {
  const offset = sub(eye, from);
  const behind = Math.min(0, dot(offset, sun));
  const away = length(sub(offset, scale(sun, behind))) / whale.lengthMetres;
  const [near, far] = SUN_RAYS.shownWithin;
  const share = Math.max(0, Math.min(1, (far - away) / (far - near)));
  return SUN_RAYS.strength * share * share * (3 - 2 * share);
}

export const BEAM_FLOATS = 12;

export function packBeam(index: number, seconds: number, sun: Vec3, eye: Vec3, target: Float32Array, slot: number): number {
  const whale = WHALES[index]!;
  const beam = beamOf(whale, seconds, sun);
  const shows = beamShows(whale, beam, sun, eye);
  target.set([...beam.from, whale.lengthMetres, ...beam.aside, shows, ...beam.across, whale.tint], slot * BEAM_FLOATS);
  return shows;
}

function groundUnderBeam(from: Vec3, sun: Vec3): Vec3 | null {
  const above = dot(from, sun);
  const inside = PLANET.radius ** 2 - dot(from, from) + above * above;
  const metres = above - Math.sqrt(Math.max(0, inside));
  return inside > 0 && metres > 0 ? add(from, scale(sun, -metres)) : null;
}

export function beforeSun({ at }: WhalePose, lengthMetres: number, sun: Vec3, eye: Vec3): number {
  const toWhale = sub(at, eye);
  const ahead = dot(toWhale, sun);
  if (ahead <= 0) return 0;
  const besideInLengths = length(sub(toWhale, scale(sun, ahead))) / lengthMetres;
  const [covers, misses] = CROSSING.coveredBy;
  return (1 - smoothstep(covers, misses, besideInLengths)) * smoothstep(...CROSSING.horizon, dot(normalize(eye), sun));
}

export interface WhaleCrossing {
  readonly seconds: number;
  readonly direction: Vec3;
  readonly sun: Vec3;
}

export function nextCrossing(planet: Planet, now: number): WhaleCrossing | null {
  const largest = WHALES.reduce((best, whale) => (whale.lengthMetres > best.lengthMetres ? whale : best));
  for (let wait = 0; wait < CROSSING.withinSeconds; wait += CROSSING.everySeconds) {
    const seconds = now + CROSSING.leadSeconds + wait;
    const sun = sunDirection(seconds);
    const ground = groundUnderBeam(whaleAt(largest, seconds).at, sun);
    if (!ground) continue;
    const direction = normalize(ground);
    const height = dot(direction, sun);
    if (height > CROSSING.sunUp[0] && height < CROSSING.sunUp[1] && waterDepthAt(planet, direction) < -CROSSING.dryMetres) return { seconds, direction, sun };
  }
  return null;
}
