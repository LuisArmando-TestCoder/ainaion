/** @central Sunlight made visible by a whale. Below each whale a beam runs away from the sun, as wide as the whale needs. Dust from its nebula hangs in the beam and catches the light, except where the whale's own body stands in the way, so rays stream around its fins and move as it swims. SUN_RAYS holds every knob; `strength: 0` turns the rays off for good. `beamOf` gives one whale's beam, `beamShows` how much of it a viewer gets, `beforeSun` how squarely a whale stands in front of the sun for that viewer, and `nextCrossing` the nearest open place that will see the largest whale swim in front of the rising sun, and when. */
import { cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { nearestWhere, ringAround, waterDepthAt } from './places.ts';
import { biomeOnGround } from './ground-kind.ts';
import { type Planet, surfaceRadius } from './planet.ts';
import { type Whale, whaleAt, type WhalePose } from './space-whale.ts';
import { bareSkyline, horizonOver, type Skyline, type SunMeeting, sunMeeting, WHALE_CHASE } from './whale-chase.ts';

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

export const CROSSING = { lookAside: 0.22, lookAbove: 0.14, coveredBy: [0.4, 0.9], horizon: [-0.08, 0.02], leadSeconds: 12, nearSunHeight: 0.02, rings: 60, ringMetres: 22, dryMetres: 1.5, wideMetres: 45, pureSand: 0.97 } as const;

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

export function packBeam(whale: Whale, seconds: number, sun: Vec3, eye: Vec3, target: Float32Array, slot: number): number {
  const beam = beamOf(whale, seconds, sun);
  const shows = beamShows(whale, beam, sun, eye);
  target.set([...beam.from, whale.lengthMetres, ...beam.aside, shows, ...beam.across, whale.tint], slot * BEAM_FLOATS);
  return shows;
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

function isWideSand(planet: Planet, direction: Vec3): boolean {
  return [direction, ...ringAround(direction, CROSSING.wideMetres)].every((place) => biomeOnGround(planet, place).sand > CROSSING.pureSand);
}

export interface Outlook {
  readonly skyline?: Skyline;
  readonly isOpen?: (direction: Vec3) => boolean;
}

export function nextCrossing(planet: Planet, here: Vec3, now: number, { skyline = bareSkyline(planet), isOpen = () => true }: Outlook = {}): WhaleCrossing | null {
  const horizon = horizonOver(planet, skyline);
  const isFree = (direction: Vec3): boolean => isOpen(direction) && skyline(direction) <= surfaceRadius(planet, direction);
  const meetingAt = (direction: Vec3): SunMeeting => sunMeeting(scale(direction, surfaceRadius(planet, direction)), 'dawn', now + CROSSING.leadSeconds + WHALE_CHASE.staysSeconds, horizon);
  const showsIt = (direction: Vec3): boolean => {
    if (waterDepthAt(planet, direction) > -CROSSING.dryMetres || !isFree(direction) || !isWideSand(planet, direction)) return false;
    return Math.abs(dot(direction, meetingAt(direction).sun) - WHALE_CHASE.sunHeight) < CROSSING.nearSunHeight;
  };
  const direction = nearestWhere(here, showsIt, CROSSING.rings, CROSSING.ringMetres);
  return direction && { direction, ...meetingAt(direction) };
}
