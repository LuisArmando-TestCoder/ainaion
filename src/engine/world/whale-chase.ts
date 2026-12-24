/** @central Where a whale that chases the sun wants to be. For whoever watches, `sunMeeting` finds when the sun next stands low over their real horizon at dawn or dusk, and the point where their line to the sun meets the whale's height. Around that point lies a sideways eight that crosses itself exactly there: out to the side once while it swings away and back twice, so the pull along the short way is four times the pull along the long way. `eightAt` gives the eight, `lengthBefore` and `phaseBefore` measure along it, so a whale can be timed to stand in the crossing when the sun does. */
import { add, cross, dot, length, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type Planet, surfaceRadius } from './planet.ts';
import { DAY_SECONDS, sunDirection } from './sky.ts';

export const WHALE_CHASE = {
  sunHeight: 0.17,
  overTheHills: 0.1,
  hillsWithinMetres: 220,
  hillsEveryMetres: 12,
  eyesAbove: 2,
  highestSun: 0.6,
  searchSeconds: 8,
  staysSeconds: 25,
  halfLengths: 2,
  depth: 0.45,
  smallest: 0.85,
  largest: 1.25,
  resizesPerSecond: 0.002,
  aheadLengths: 0.4,
  tightestLengths: 0.42,
  passedRadians: 1.2,
  cutsCorners: 0.93,
  phaseSteps: 0.004,
  turnEaseSeconds: 3,
  climbsPerSecond: 0.05,
} as const;

export type Twilight = 'dawn' | 'dusk';
export type Horizon = (viewer: Vec3, toward: Vec3) => number;

export type Skyline = (direction: Vec3) => number;

export interface SunMeeting {
  readonly seconds: number;
  readonly sun: Vec3;
}

export const bareSkyline = (planet: Planet): Skyline => (direction) => surfaceRadius(planet, direction);

export function horizonOver(planet: Planet, skyline: Skyline = bareSkyline(planet)): Horizon {
  return (viewer, toward) => {
    const up = normalize(viewer);
    const eye = length(viewer) + WHALE_CHASE.eyesAbove;
    const ahead = normalize(tangentPart(toward, up));
    let highest = 0;
    for (let metres = WHALE_CHASE.hillsEveryMetres; metres < WHALE_CHASE.hillsWithinMetres; metres += WHALE_CHASE.hillsEveryMetres) {
      const angle = metres / eye;
      const ground = skyline(add(scale(up, Math.cos(angle)), scale(ahead, Math.sin(angle))));
      const rise = ground * Math.cos(angle) - eye;
      highest = Math.max(highest, rise / Math.hypot(rise, ground * Math.sin(angle)));
    }
    return highest;
  };
}

const heightOf = (up: Vec3, seconds: number): number => dot(up, sunDirection(seconds));

function passes(up: Vec3, twilight: Twilight, height: number, from: number): number {
  const way = twilight === 'dawn' ? 1 : -1;
  const over = (seconds: number): number => way * (heightOf(up, seconds) - height);
  let nearest = { seconds: from, miss: Infinity };
  for (let seconds = from; seconds < from + DAY_SECONDS; seconds += WHALE_CHASE.searchSeconds) {
    const [now, next] = [over(seconds), over(seconds + WHALE_CHASE.searchSeconds)];
    if (now < 0 && next >= 0) return seconds + (WHALE_CHASE.searchSeconds * now) / (now - next);
    if (next > now && Math.abs(now) < nearest.miss) nearest = { seconds, miss: Math.abs(now) };
  }
  return nearest.seconds;
}

export function sunMeeting(viewer: Vec3, twilight: Twilight, now: number, horizon: Horizon): SunMeeting {
  const up = normalize(viewer);
  const from = now - WHALE_CHASE.staysSeconds;
  const first = passes(up, twilight, WHALE_CHASE.sunHeight, from);
  const hills = horizon(viewer, sunDirection(first)) + WHALE_CHASE.overTheHills;
  const seconds = hills > WHALE_CHASE.sunHeight ? passes(up, twilight, Math.min(WHALE_CHASE.highestSun, hills), from) : first;
  return { seconds, sun: sunDirection(seconds) };
}

export interface Eight {
  readonly middle: Vec3;
  readonly aside: Vec3;
  readonly away: Vec3;
  readonly altitude: number;
  readonly reach: number;
}

export function eightFor(viewer: Vec3, sun: Vec3, altitude: number, reach: number): Eight {
  const along = dot(viewer, sun);
  const metres = -along + Math.sqrt(along * along + altitude * altitude - dot(viewer, viewer));
  const middle = normalize(add(viewer, scale(sun, metres)));
  const away = normalize(tangentPart(sun, middle));
  return { middle, away, aside: cross(middle, away), altitude, reach };
}

export function eightAt({ middle, aside, away, altitude, reach }: Eight, phase: number): Vec3 {
  return normalize(add(scale(middle, altitude), add(scale(aside, reach * Math.sin(phase)), scale(away, WHALE_CHASE.depth * reach * Math.sin(2 * phase)))));
}

const PARTS = 128;
const LENGTHS = Array.from({ length: PARTS }).reduce<number[]>((lengths, _, part) => {
  const phase = ((part + 0.5) * Math.PI) / PARTS;
  const pace = Math.sqrt(Math.cos(phase) ** 2 + (2 * WHALE_CHASE.depth * Math.cos(2 * phase)) ** 2);
  return [...lengths, lengths[part]! + (pace * Math.PI) / PARTS];
}, [0]);
export const HALF_EIGHT = LENGTHS[PARTS]!;

export function lengthBefore(phase: number): number {
  const loops = Math.floor(phase / Math.PI);
  const part = (phase / Math.PI - loops) * PARTS;
  const whole = Math.min(PARTS - 1, Math.floor(part));
  return loops * HALF_EIGHT + LENGTHS[whole]! + (LENGTHS[whole + 1]! - LENGTHS[whole]!) * (part - whole);
}

export function phaseBefore(length: number): number {
  const loops = Math.floor(length / HALF_EIGHT);
  const rest = length - loops * HALF_EIGHT;
  const after = Math.max(1, LENGTHS.findIndex((at) => at >= rest));
  const [low, high] = [LENGTHS[after - 1]!, LENGTHS[after]!];
  return ((loops * PARTS + after - 1 + (rest - low) / (high - low)) * Math.PI) / PARTS;
}
