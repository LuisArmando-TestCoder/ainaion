/** @central The camera of a lesson. While a stone goes far, the view rises from behind the being to one that holds the whole path, seen from the side, and comes back down in time to see the stone return. `aside` is how far the card pushes the middle of the free page to the right, in half heights of the page, and the world is held there. The view turns around the world before it rises, so it never passes through the ground and never looks straight down. */
import type { CameraPose } from '../../engine/camera/index.ts';
import { add, cross, dot, length, mix, normalize, scale, smoothstep, sub, type Vec3 } from '../../engine/math/index.ts';
import { flownFor, isOver, secondsLeft, type Thrown } from './throwing.ts';
import { sampleBefore } from '../../engine/physics/index.ts';

export const STONE_CAMERA = { farSeconds: 8, risesAfter: 1.2, comesBackBefore: 5, stays: 3, takes: 3.4, reach: 2.7, above: 0.3, farthest: 6, asideRate: 3 } as const;

const C = STONE_CAMERA;

export interface StoneCamera {
  readonly look: (pose: CameraPose, stone: Thrown | undefined, sun: Vec3, aside: number, now: number, seconds: number) => CameraPose;
  readonly share: () => number;
}

export const goesFar = ({ flight }: Thrown): boolean => flight.seconds > C.farSeconds;

export function wantsOverview(stone: Thrown, now: number): boolean {
  if (!goesFar(stone) || now - stone.leftAt < C.risesAfter) return false;
  if (stone.flight.end === 'returns') return secondsLeft(stone, now) > C.comesBackBefore;
  return !isOver(stone, now) || -secondsLeft(stone, now) < C.stays;
}

function turnedBetween(from: Vec3, to: Vec3, share: number): Vec3 {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(from, to))));
  if (angle < 1e-6) return from;
  const across = normalize(cross(cross(from, to), from));
  return normalize(add(scale(from, Math.cos(angle * share)), scale(across, Math.sin(angle * share))));
}

export function overviewPose(pose: CameraPose, { flight }: Thrown, farthest: number, sun: Vec3, aside: number, share: number): CameraPose {
  const up = normalize(flight.from);
  const side = normalize(cross(flight.from, flight.velocity));
  const lit = scale(side, dot(side, sun) < 0 ? -1 : 1);
  const beside = normalize(add(lit, scale(up, C.above)));
  const start = length(pose.eye);
  const direction = turnedBetween(normalize(pose.eye), beside, smoothstep(0, 0.8, share));
  const radius = start * ((C.reach * farthest) / start) ** smoothstep(0.02, 1, share);
  const eye = scale(direction, radius);
  const looks = turnedBetween(normalize(sub(pose.target, pose.eye)), scale(direction, -1), smoothstep(0, 0.9, share));
  const near = length(sub(pose.target, pose.eye));
  const upright = normalize(mix(pose.up, up, share));
  const left = normalize(cross(upright, looks));
  const past = scale(left, aside * Math.tan(pose.fieldOfView / 2) * share);
  return { ...pose, eye, target: add(eye, scale(add(looks, past), near + (radius - near) * share)), up: upright };
}

export function createStoneCamera(): StoneCamera {
  let [share, asideNow] = [0, 0];
  let watched: Thrown | undefined;
  return {
    look: (pose, stone, sun, aside, now, seconds) => {
      asideNow += (aside - asideNow) * (1 - Math.exp(-C.asideRate * seconds));
      const isWanted = stone !== undefined && wantsOverview(stone, now);
      if (isWanted) watched = stone;
      share = Math.max(0, Math.min(1, share + ((isWanted ? 1 : -1) * seconds) / C.takes));
      if (share === 0 || !watched) return pose;
      const { times, places } = watched.flight;
      const seen = sampleBefore(times, flownFor(watched, now));
      const farthest = places.slice(0, seen + 1).reduce((far, place) => Math.max(far, length(place)), 0);
      const framed = Math.min(farthest, C.farthest * length(watched.flight.from));
      return overviewPose(pose, watched, framed, sun, asideNow, smoothstep(0, 1, share));
    },
    share: () => share,
  };
}
