/** @central Sunlight made visible by whatever flies. Below each flyer, be it a whale, a ship, a palace, a giant or a boat, a beam runs away from the sun, as wide as the flyer needs. Dust hangs in the beam and catches the light, except where the flyer's own body stands in the way, so rays stream around its fins and move as it moves. A `Flyer` is all the system asks of anybody. SUN_RAYS holds every knob; `strength: 0` turns the rays off for good. `beamOf` gives one flyer's beam, `beamShows` how much of it a viewer gets, `strongestBeams` picks the few that are worth drawing and lets the weakest of them fade before another takes its place, leaving out whoever `lands` and rests on the ground or the water, and `airOf` spreads the same dust over more metres the larger the flyer is. `beforeSun` says how squarely a whale stands in front of the sun for a viewer, and `nextCrossing` gives the nearest open place that will see the largest whale swim in front of the rising sun, and when. */
import { cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { nearestWhere, ringAround, waterDepthAt } from './places.ts';
import { biomeOnGround } from './ground-kind.ts';
import { type Planet, seaRadiusOf, surfaceRadius } from './planet.ts';
import type { WhalePose } from './space-whale.ts';
import { bareSkyline, horizonOver, type Skyline, type SunMeeting, sunMeeting, WHALE_CHASE } from './whale-chase.ts';

export const SUN_RAYS = {
  strength: 1,
  beams: 6,
  halfWidth: 0.64,
  steps: 22,
  taps: 4,
  overLand: { steps: 14, taps: 1 },
  scatterSteps: 0.7,
  mostLengths: 5,
  dust: 0.011,
  dustSettlesMetres: 95,
  shade: 0.007,
  measure: 150,
  haze: { hangs: 0.6, gathers: 0.5 },
  phase: 0.72,
  aside: 0.03,
  streaks: 0.95,
  streaksDrawnOut: 0.25,
  between: 0.05,
  colour: [1, 0.8, 0.52],
  streakDrift: 0.006,
  blurs: 0.035,
  shownWithin: [1.6, 4.2],
  dusk: [-0.12, 0.02],
  yields: 1.35,
  aloft: [0.5, 1.4],
  shadeCells: 256,
} as const;

export const CROSSING = { lookAside: 0.22, lookAbove: 0.14, coveredBy: [0.4, 0.9], horizon: [-0.08, 0.02], leadSeconds: 12, nearSunHeight: 0.02, rings: 60, ringMetres: 22, dryMetres: 1.5, wideMetres: 45, pureSand: 0.97 } as const;

export interface Flyer {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly back: Vec3;
  readonly metres: number;
  readonly grain: number;
  readonly haze: number;
  readonly share: number;
  readonly lands: boolean;
  readonly which: number;
}

export interface Beam {
  readonly from: Vec3;
  readonly aside: Vec3;
  readonly across: Vec3;
}

export function beamOf({ at, heading, back }: Pick<Flyer, 'at' | 'heading' | 'back'>, sun: Vec3): Beam {
  const level = tangentPart(heading, sun);
  const aside = normalize(length(level) > 0.05 ? level : tangentPart(back, sun));
  return { from: at, aside, across: cross(sun, aside) };
}

function lengthsBeside({ at, metres }: Pick<Flyer, 'at' | 'metres'>, sun: Vec3, eye: Vec3): number {
  const offset = sub(eye, at);
  const behind = Math.min(0, dot(offset, sun));
  return length(sub(offset, scale(sun, behind))) / metres;
}

export function beamShows(flyer: Pick<Flyer, 'at' | 'metres' | 'share'>, sun: Vec3, eye: Vec3): number {
  const [near, far] = SUN_RAYS.shownWithin;
  return SUN_RAYS.strength * flyer.share * (1 - smoothstep(near, far, lengthsBeside(flyer, sun, eye)));
}

export function sunReachesUp(at: Vec3, sun: Vec3, groundRadius: number): number {
  const dips = Math.sqrt(Math.max(0, 1 - (groundRadius / Math.max(length(at), groundRadius)) ** 2));
  const [gone, whole] = SUN_RAYS.dusk;
  return smoothstep(gone, whole, dot(normalize(at), sun) + dips);
}

export interface LandBelow {
  readonly radius: number;
  readonly metresOver: (at: Vec3) => number;
}

export function landBelow(planet: Planet): LandBelow {
  const sea = seaRadiusOf(planet);
  return { radius: planet.recipe.shape.radius, metresOver: (at) => length(at) - Math.max(sea, surfaceRadius(planet, normalize(at))) };
}

export const aloftShare = (metresUp: number, metres: number): number => smoothstep(...SUN_RAYS.aloft, metresUp / metres);

export interface ShownBeam<Each extends Flyer> {
  readonly flyer: Each;
  readonly shows: number;
}

export function strongestBeams<Each extends Flyer>(flyers: readonly Each[], sun: Vec3, eye: Vec3, { radius, metresOver }: LandBelow): readonly ShownBeam<Each>[] {
  const ranked = flyers
    .map((flyer) => {
      const reaching = beamShows(flyer, sun, eye) * sunReachesUp(flyer.at, sun, radius);
      const shows = reaching > 0 && flyer.lands ? reaching * aloftShare(metresOver(flyer.at), flyer.metres) : reaching;
      return { flyer, shows, weight: (shows * flyer.metres) / (1 + lengthsBeside(flyer, sun, eye)) };
    })
    .filter(({ weight }) => weight > 0)
    .toSorted((one, other) => other.weight - one.weight);
  const next = ranked[SUN_RAYS.beams]?.weight ?? 0;
  return ranked.slice(0, SUN_RAYS.beams).map(({ flyer, shows, weight }) => ({ flyer, shows: next > 0 ? shows * smoothstep(1, SUN_RAYS.yields, weight / next) : shows }));
}

export interface DustyAir {
  readonly dust: number;
  readonly settles: number;
  readonly shade: number;
  readonly hangs: number;
}

export function airOf({ metres, haze }: Pick<Flyer, 'metres' | 'haze'>): DustyAir {
  const { dust, dustSettlesMetres, shade, measure, haze: { hangs, gathers } } = SUN_RAYS;
  const thinned = Math.min(1, measure / metres);
  const thickened = 1 + haze * (Math.max(1, measure / metres) ** gathers - 1);
  return { dust: dust * thinned * thickened, settles: dustSettlesMetres / thinned, shade: shade * thinned, hangs: haze * hangs };
}

export const BEAM_FLOATS = 16;

export function packBeam({ flyer, shows }: ShownBeam<Flyer>, sun: Vec3, target: Float32Array, slot: number): void {
  const { from, aside, across } = beamOf(flyer, sun);
  const { dust, settles, shade, hangs } = airOf(flyer);
  target.set([...from, flyer.metres, ...aside, shows, ...across, flyer.grain, dust, settles, shade, hangs], slot * BEAM_FLOATS);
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
