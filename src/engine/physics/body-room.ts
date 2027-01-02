/** @central The room a standing body takes up, whichever way it faces. The walker stops at what lies straight ahead of it, but a rail, a wall or a rock met at a slant, from behind or while turning is beside it, and a body is as wide as its shoulders. So whatever stands higher than the knees and comes closer than `radius` on any side eases the body off, just as fast as it walks in, and what is left of its pace carries it along the wall. Where that takes back most of his way and the thing lies ahead of him, he counts as stopped, so nobody walks on the spot. Between two walls it finds the middle. It asks only whether a point is solid, never what it is or where. It never eases anybody over an edge, nor so near a seat or a low table that a foot would come down on it. BODY_ROOM holds the measures. */
import { standingFrame } from '../anim/dodging.ts';
import type { Loosened } from '../math/loosened.ts';
import { add, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { gapToward, solidIn } from './surface.ts';
import { type Ground, WALL_ROOM, type WalkerState } from './walker.ts';

export const BODY_ROOM = { radius: 0.34, heights: [0.7, 1.05], directions: 8, nearestCounts: 3, eases: { least: 1.2, perSpeed: 1.2 }, stepsMost: 0.25, heel: 0.2, stops: { within: WALL_ROOM.ahead + WALL_ROOM.feelsAgainAt[0], takes: 0.5 } } as const;

export interface Heading {
  readonly presses?: boolean;
  readonly isLed?: boolean;
}

export type BodyRoomMeasures = Loosened<typeof BODY_ROOM>;

function easedOff(walker: WalkerState, ground: Ground, { radius, heights, directions, nearestCounts }: BodyRoomMeasures): Vec3 {
  const { up, right, forward } = standingFrame(walker.position, walker.forward);
  const isSolid = solidIn(ground);
  const pushes = Array.from({ length: directions }, (_, index): Vec3 => {
    const angle = (2 * Math.PI * index) / directions;
    const way = add(scale(forward, Math.cos(angle)), scale(right, Math.sin(angle)));
    const gap = Math.min(...heights.map((height) => gapToward(isSolid, add(walker.position, scale(up, height)), way, radius) ?? radius));
    return scale(way, gap - radius);
  });
  const farthest = Math.max(...pushes.map(length));
  if (farthest === 0) return [0, 0, 0];
  const together = pushes.map((push) => scale(push, (length(push) / farthest) ** nearestCounts)).reduce(add);
  return scale(together, Math.min(1, farthest / Math.max(farthest, length(together))));
}

export function easedAside(walker: WalkerState, push: Vec3, ground: Ground, seconds: number, { eases, stepsMost, heel }: BodyRoomMeasures = BODY_ROOM): WalkerState {
  const metres = length(push);
  if (!walker.grounded || metres === 0) return walker;
  const most = Math.max(eases.least, eases.perSpeed * Math.abs(walker.speed)) * seconds;
  const beside = normalize(add(walker.position, scale(push, Math.min(1, most / metres))));
  const { radius } = ground.under(beside);
  const behind = ground.under(normalize(add(walker.position, scale(push, (Math.min(most, metres) + heel) / metres))));
  if (Math.abs(radius - length(walker.position)) > stepsMost || behind.radius - radius > stepsMost) return walker;
  return { ...walker, position: scale(beside, radius), forward: normalize(tangentPart(walker.forward, beside)) };
}

function isHeldUp(before: WalkerState, after: WalkerState, ground: Ground, seconds: number, presses: boolean, { heights, stops }: BodyRoomMeasures): boolean {
  const { up, forward } = standingFrame(before.position, before.forward);
  const taken = -dot(sub(after.position, before.position), forward);
  const isTurnedBack = before.speed > 0 && taken >= stops.takes * before.speed * seconds;
  if (!isTurnedBack && !presses) return false;
  const isSolid = solidIn(ground);
  return heights.some((height) => gapToward(isSolid, add(before.position, scale(up, height)), forward, stops.within) !== null);
}

export function keptOffWalls(walker: WalkerState, ground: Ground, seconds: number, { presses = false, isLed = false }: Heading = {}, measures: BodyRoomMeasures = BODY_ROOM): WalkerState {
  if (!walker.grounded) return walker;
  const eased = easedAside(walker, easedOff(walker, ground, measures), ground, seconds, measures);
  return !isLed && !walker.blocked && isHeldUp(walker, eased, ground, seconds, presses, measures) ? { ...eased, speed: 0, blocked: true } : eased;
}
