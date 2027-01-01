/** @central Where the little giant wants to go. Its friend leaves crumbs where he has walked and a gate wherever he went through a portal. While the way to his side is clear it goes straight there; otherwise it follows the crumbs, cutting across to the farthest one it can walk to, and it goes through every gate he went through, from the side he did: when it has slipped past the door it comes back before it. It climbs only where he has climbed. */
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { HEEL } from './plan.ts';

export interface Crumb {
  readonly at: Vec3;
  readonly beyond?: Vec3;
}

export interface Heel {
  readonly crumbs: readonly Crumb[];
  readonly side: 1 | -1;
  readonly isResting: boolean;
  readonly aim: Aim;
  readonly sinceLooked: number;
}

export interface Leader {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly speed: number;
}

export interface Aim {
  readonly to: Vec3;
  readonly kind: 'side' | 'crumb' | 'climb' | 'gate';
}

export interface HeelWalk {
  readonly to: Vec3;
  readonly metresPerSecond: number;
  readonly climbs: boolean;
}

export type CanWalk = (from: Vec3, to: Vec3) => boolean;

export const heelAt = (at: Vec3): Heel => ({ crumbs: [], side: 1, isResting: false, aim: { to: at, kind: 'side' }, sinceLooked: Infinity });

export function withCrumb(heel: Heel, at: Vec3): Heel {
  const last = heel.crumbs.at(-1);
  if (last && !last.beyond && distanceBetween(last.at, at) < HEEL.crumbMetres) return heel;
  return { ...heel, crumbs: [...heel.crumbs, { at }] };
}

export function withGate(heel: Heel, at: Vec3, beyond: Vec3): Heel {
  return { ...heel, crumbs: [...heel.crumbs, { at }, { at, beyond }], sinceLooked: Infinity };
}

export function throughGate(heel: Heel): Heel {
  const gate = heel.crumbs.findIndex(({ beyond }) => beyond);
  return { ...heel, crumbs: heel.crumbs.slice(gate + 1), sinceLooked: Infinity };
}

export function trailMetres(at: Vec3, { crumbs }: Heel): number {
  let metres = 0;
  let from = at;
  for (const crumb of crumbs) {
    if (!crumb.beyond) metres += distanceBetween(from, crumb.at);
    else continue;
    from = crumb.at;
  }
  return metres;
}

function spotsBeside({ at, heading }: Leader, side: number): readonly { readonly to: Vec3; readonly side: 1 | -1 }[] {
  const right = cross(heading, normalize(at));
  const beside = (which: 1 | -1) => ({ side: which, to: add(at, add(scale(right, which * HEEL.beside), scale(heading, HEEL.ahead))) });
  const own = side > 0 ? 1 : -1;
  return [beside(own), beside(own > 0 ? -1 : 1), { side: own, to: add(at, scale(heading, -HEEL.behind)) }];
}

function evenlyFrom<Item>(items: readonly Item[], most: number): readonly Item[] {
  if (items.length <= most) return items;
  return Array.from({ length: most }, (_, index) => items[Math.round((index * (items.length - 1)) / (most - 1))]!);
}

function leadsThrough(at: Vec3, sill: Vec3, beyond: Vec3): boolean {
  const through = normalize(sub(beyond, sill));
  const from = sub(at, sill);
  const ahead = HEEL.gateBefore - dot(from, through);
  if (ahead <= 0) return false;
  const aside = length(tangentPart(sub(from, scale(through, dot(from, through))), normalize(at)));
  return (aside * HEEL.gateBeyond) / (ahead + HEEL.gateBeyond) < HEEL.gateAside;
}

function aimOf(heel: Heel, at: Vec3, friend: Leader, canWalk: CanWalk): Pick<Heel, 'aim' | 'side'> {
  if (distanceBetween(at, friend.at) < HEEL.looksAhead) {
    const spot = spotsBeside(friend, heel.side).find(({ to }) => canWalk(friend.at, to) && canWalk(at, to));
    if (spot) return { side: spot.side, aim: { to: spot.to, kind: 'side' } };
  }
  const { side } = heel;
  const [next] = heel.crumbs;
  if (!next) return { side, aim: { to: friend.at, kind: 'climb' } };
  if (next.beyond) return { side, aim: { to: leadsThrough(at, next.at, next.beyond) ? next.beyond : next.at, kind: 'gate' } };
  const gate = heel.crumbs.findIndex(({ beyond }) => beyond);
  const near = heel.crumbs.slice(0, gate < 0 ? undefined : gate).filter((crumb) => distanceBetween(crumb.at, at) < HEEL.looksAhead);
  const farthest = evenlyFrom(near, HEEL.looksAtCrumbs).findLast((crumb) => canWalk(at, crumb.at));
  return farthest ? { side, aim: { to: farthest.at, kind: 'crumb' } } : { side, aim: { to: next.at, kind: 'climb' } };
}

function withoutPassed(heel: Heel, at: Vec3): Heel {
  const reached = heel.crumbs.findLastIndex((crumb, index) => {
    if (crumb.beyond) return false;
    const isBeforeGate = heel.crumbs[index + 1]?.beyond !== undefined;
    return distanceBetween(crumb.at, at) < (isBeforeGate ? HEEL.atGate : HEEL.atCrumb);
  });
  return reached < 0 ? heel : { ...heel, crumbs: heel.crumbs.slice(reached + 1), sinceLooked: Infinity };
}

const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export function stepHeel(before: Heel, at: Vec3, friend: Leader, canWalk: CanWalk, seconds: number): { readonly heel: Heel; readonly walk: HeelWalk | null } {
  const passed = withoutPassed({ ...before, sinceLooked: before.sinceLooked + seconds }, at);
  const isFresh = passed.sinceLooked < HEEL.looksEvery;
  const looked = isFresh ? passed : { ...passed, ...aimOf(passed, at, friend, canWalk), sinceLooked: 0 };
  if (looked.aim.kind !== 'side') {
    const metresPerSecond = looked.aim.kind === 'gate' ? Math.max(HEEL.gatePace, friend.speed) : clamped(friend.speed + trailMetres(at, looked) * HEEL.closing, HEEL.slowest, HEEL.fastest);
    return { heel: { ...looked, isResting: false }, walk: { to: looked.aim.to, metresPerSecond, climbs: looked.aim.kind === 'climb' } };
  }
  const [spot] = spotsBeside(friend, looked.side);
  const isBeside = canWalk(friend.at, spot!.to);
  const to = isBeside ? spot!.to : looked.aim.to;
  const apart = length(tangentPart(sub(to, at), normalize(at)));
  const isWithFriend = distanceBetween(at, friend.at) < HEEL.near;
  const isResting = friend.speed < HEEL.stillBelow && isWithFriend && (before.isResting || apart < HEEL.restsWithin);
  const heel = { ...looked, crumbs: [], isResting };
  if (isResting) return { heel, walk: null };
  return { heel, walk: { to, metresPerSecond: clamped(friend.speed + (apart - HEEL.restsWithin / 2) * HEEL.closing, HEEL.slowest, HEEL.fastest), climbs: false } };
}
