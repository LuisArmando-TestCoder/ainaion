/** @central What somebody stands on where a body is not simply ground: a root, a bough, a ledge or the floor under one. It is measured from the height of whoever stands there, so the way under a thing stays free. Where their own body would not fit there is a wall, but only where that lies deeper than where they already stand, so nobody is ever lifted, dropped or held. Such a wall is as high as it is drawn, as long as somebody could get onto it. */
import { distanceBetween, length, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { metTowards } from './asking.ts';
import { isWithin, type LayeredBody, TOUCHED_BODY } from './body.ts';

export const FOOTING = { heights: [0.35, 0.7], stepsOnto: 0.35, underfoot: 0.25, looksDown: 0.9, marksEvery: 0.1, wall: 9, climbs: { highest: 2.75, every: 0.4 }, deepest: 0.25 } as const;

export interface Footing {
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
}

export function createFooting(bodyAt: (at: Vec3) => LayeredBody): Footing {
  const { heights, stepsOnto, underfoot, looksDown, marksEvery, wall, climbs, deepest } = FOOTING;
  const roomOver = (body: LayeredBody, feet: Vec3): number => Math.max(-deepest, Math.min(...heights.map((metres) => body.outside(scale(feet, 1 + metres / length(feet)), deepest))));

  let stoodLast: { readonly body: LayeredBody; readonly at: Vec3; readonly room: number } | undefined;
  const roomWhereStood = (body: LayeredBody, at: Vec3): number => {
    if (stoodLast?.body !== body || distanceBetween(stoodLast.at, at) > 0) stoodLast = { body, at, room: roomOver(body, at) };
    return stoodLast.room;
  };

  const isSolidAt = (body: LayeredBody, up: Vec3, high: number): boolean => isWithin(body, scale(up, high));
  const topOfWall = (body: LayeredBody, up: Vec3, level: number, solidAt: number): number => {
    if (isSolidAt(body, up, level + climbs.highest)) return level + wall;
    let high = level + solidAt + climbs.every;
    while (high <= level + climbs.highest && isSolidAt(body, up, high)) high += climbs.every;
    const top = high - (metTowards(body, scale(up, high), scale(up, -1), climbs.every, { every: marksEvery, first: 0 }) ?? 0);
    const isReached = top <= level + climbs.highest && !heights.some((metres) => isSolidAt(body, up, top + metres));
    return isReached ? top : level + wall;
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
    const solidAt = isOwnSpot ? undefined : (heights.findLast((metres) => isSolidAt(body, up, level + metres)) ?? (free <= 0 ? stepsOnto : undefined));
    const stoodRoom = solidAt !== undefined ? roomWhereStood(body, stood) : 0;
    if (solidAt !== undefined && (stoodRoom >= 0 || roomOver(body, feet) < stoodRoom)) return topOfWall(body, up, level, solidAt);
    if (free <= 0) return -Infinity;
    const met = metTowards(body, scale(up, from), scale(up, -1), falls, { every: marksEvery, first: from % marksEvery });
    return met === undefined ? -Infinity : from - met;
  };

  return { topOver };
}
