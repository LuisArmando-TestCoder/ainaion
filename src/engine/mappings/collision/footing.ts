/** @central What somebody stands on where a body is not simply ground: a root, a bough, a ledge or the floor under one. It is measured from the height of whoever stands there, so the way under a thing stays free. Where their own body would not fit there is a wall, but only where that lies deeper than where they already stand, so nobody is ever lifted, dropped or held. */
import { distanceBetween, length, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { metTowards } from './asking.ts';
import { isWithin, type LayeredBody, TOUCHED_BODY } from './body.ts';

export const FOOTING = { heights: [0.35, 0.7], stepsOnto: 0.35, underfoot: 0.25, looksDown: 0.9, marksEvery: 0.1, wall: 9, deepest: 0.25 } as const;

export interface Footing {
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
}

export function createFooting(bodyAt: (at: Vec3) => LayeredBody): Footing {
  const { heights, stepsOnto, underfoot, looksDown, marksEvery, wall, deepest } = FOOTING;
  const roomOver = (body: LayeredBody, feet: Vec3): number => Math.max(-deepest, Math.min(...heights.map((metres) => body.outside(scale(feet, 1 + metres / length(feet)), deepest))));

  let stoodLast: { readonly body: LayeredBody; readonly at: Vec3; readonly room: number } | undefined;
  const roomWhereStood = (body: LayeredBody, at: Vec3): number => {
    if (stoodLast?.body !== body || distanceBetween(stoodLast.at, at) > 0) stoodLast = { body, at, room: roomOver(body, at) };
    return stoodLast.room;
  };

  const topOver: Footing['topOver'] = (floor: Vec3, standing: Vec3): number => {
    const body = bodyAt(floor);
    const up = normalize(floor);
    const level = Math.max(length(floor), length(standing));
    const [from, falls] = [level + stepsOnto, stepsOnto + Math.min(looksDown, level - length(floor))];
    const free = body.outside(scale(up, from), body.meets ? TOUCHED_BODY.asksOnlySide : falls);
    if (!body.meets && free >= falls) return -Infinity;
    const feet = scale(up, level);
    const stood = scale(normalize(standing), level);
    const isOwnSpot = distanceBetween(feet, stood) < underfoot;
    if (free <= 0 && isOwnSpot) return level;
    const isWall = !isOwnSpot && (free <= 0 || heights.some((metres) => isWithin(body, scale(up, level + metres))));
    const stoodRoom = isWall ? roomWhereStood(body, stood) : 0;
    if (isWall && (stoodRoom >= 0 || roomOver(body, feet) < stoodRoom)) return level + wall;
    if (free <= 0) return -Infinity;
    const met = metTowards(body, scale(up, from), scale(up, -1), falls, { every: marksEvery, first: from % marksEvery });
    return met === undefined ? -Infinity : from - met;
  };

  return { topOver };
}
