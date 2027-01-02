/** @central The room a standing body takes up, whichever way it faces. The walker stops at what lies straight ahead of it, but a rail, a wall or a rock met at a slant, from behind or while turning is beside it, and a body is as wide as its shoulders. So whatever stands higher than the knees and comes closer than `radius` on any side eases the body off, just as fast as it walks in, and what is left of its pace carries it along the wall. Between two walls it finds the middle. It asks only whether a point is solid, never what it is or where. It never eases anybody over an edge, nor so near a seat or a low table that a foot would come down on it. BODY_ROOM holds the measures. */
import { standingFrame } from '../anim/dodging.ts';
import type { Loosened } from '../math/loosened.ts';
import { add, length, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { gapToward, solidIn } from './surface.ts';
import type { Ground, WalkerState } from './walker.ts';

export const BODY_ROOM = { radius: 0.34, heights: [0.7, 1.05], directions: 8, nearestCounts: 3, eases: { least: 1.2, perSpeed: 1.2 }, stepsMost: 0.25, heel: 0.2 } as const;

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

export function keptOffWalls(walker: WalkerState, ground: Ground, seconds: number, measures: BodyRoomMeasures = BODY_ROOM): WalkerState {
  return walker.grounded ? easedAside(walker, easedOff(walker, ground, measures), ground, seconds, measures) : walker;
}
