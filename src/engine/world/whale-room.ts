/** @central The room other flyers leave the space whales: a capsule around each whale and along the path it is about to swim, and, while a whale is crossing the sun, the line from the viewer to the sun. It asks only `whaleAt` where a whale is and will be, so it follows any path the whales are given. */
import type { Capsule } from '../math/capsule.ts';
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { SunAt } from './planet-turn.ts';
import { sunDirection } from './sky.ts';
import { type Whale, whaleAt, WHALES } from './space-whale.ts';

export const WHALE_ROOM = {
  marginMetres: 28,
  pathSeconds: 40,
  pathEverySeconds: 8,
  sunLineMetres: 40,
  sunLineReach: 900,
  crossingSeconds: 24,
  crossingEverySeconds: 4,
} as const;

export function roomOf(whale: Whale): number {
  return whale.lengthMetres / 2 + WHALE_ROOM.marginMetres;
}

export function whaleRooms(seconds: number, whales: readonly Whale[] = WHALES): readonly Capsule[] {
  const legs = Array.from({ length: WHALE_ROOM.pathSeconds / WHALE_ROOM.pathEverySeconds }, (_, leg) => leg * WHALE_ROOM.pathEverySeconds);
  return whales.flatMap((whale) =>
    legs.map((ahead) => ({
      from: whaleAt(whale, seconds + ahead).at,
      to: whaleAt(whale, seconds + ahead + WHALE_ROOM.pathEverySeconds).at,
      radius: roomOf(whale),
    })),
  );
}

export function crossesSun(whale: Whale, viewer: Vec3, seconds: number, sunAt: SunAt = sunDirection): boolean {
  const sun = sunAt(seconds);
  const offset = sub(whaleAt(whale, seconds).at, viewer);
  const along = dot(offset, sun);
  return dot(sun, normalize(viewer)) > 0 && along > 0 && distanceBetween(offset, scale(sun, along)) < roomOf(whale);
}

export function sunLine(viewer: Vec3, seconds: number, whales: readonly Whale[] = WHALES, sunAt: SunAt = sunDirection): readonly Capsule[] {
  const moments = Array.from({ length: WHALE_ROOM.crossingSeconds / WHALE_ROOM.crossingEverySeconds + 1 }, (_, step) => seconds + step * WHALE_ROOM.crossingEverySeconds);
  if (!whales.some((whale) => moments.some((moment) => crossesSun(whale, viewer, moment, sunAt)))) return [];
  return [{ from: viewer, to: add(viewer, scale(sunAt(seconds), WHALE_ROOM.sunLineReach)), radius: WHALE_ROOM.sunLineMetres }];
}
