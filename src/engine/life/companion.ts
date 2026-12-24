/** @central The mind of the being once it belongs to the Wendigo. It looks for its friend, walks to it around water, rock and stone, stays beside it, waits behind it while it opens a door, and follows it through every door. The Wendigo leaves crumbs only where it has walked, so the way after it can always be walked; a door leaves a gate between crumbs, which is stepped through and never walked around. The mind only says where to go; the being walks there with its own body. */
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Door, Monster } from './monster.ts';
import { findPath, type Path, type Terrain } from './pathfinding.ts';
import { onSurface } from './surface.ts';

export const COMPANION = {
  crumbMetres: 1.5,
  pickedWithin: 1.1,
  gateWithin: 0.45,
  gateAhead: 1.7,
  gateBehind: 1,
  jumpMetres: 25,
  looksAhead: 17,
  replanSeconds: 1.2,
  maxSlope: 0.9,
  besideMetres: 1.7,
  behindMetres: 0.7,
  waitsBehind: 1.9,
  restsWithin: 0.45,
  stirsBeyond: 1.3,
  arriveMetres: 0.45,
  closing: 0.55,
  slowest: 0.45,
  fastest: 2.4,
} as const;

export interface Crumb {
  readonly at: Vec3;
  readonly isGate: boolean;
}

export interface Companion {
  readonly crumbs: readonly Crumb[];
  readonly seenAt: Vec3;
  readonly droppedAt: Vec3;
  readonly path: Path | null;
  readonly waypoint: number;
  readonly planAge: number;
  readonly isResting: boolean;
}

export interface Walk {
  readonly toward: Vec3;
  readonly metresPerSecond: number;
}

export interface CompanionWorld {
  readonly at: Vec3;
  readonly friend: Monster;
  readonly terrain: Terrain;
}

const ground = (at: Vec3): Crumb => ({ at, isGate: false });
const NO_PLAN = { path: null, waypoint: 1, planAge: Infinity } as const;

export function companionOf(friend: Vec3, way: readonly Vec3[]): Companion {
  return { crumbs: way.map(ground), seenAt: friend, droppedAt: friend, ...NO_PLAN, isResting: false };
}

function gateOf({ there }: Door): readonly Crumb[] {
  const off = (metres: number): Vec3 => add(there.ground, scale(there.facing, metres));
  return [ground(off(COMPANION.gateAhead)), { at: off(-COMPANION.gateBehind), isGate: true }];
}

function withFriendsTrail(mind: Companion, { at, door }: Monster): Companion {
  if (distanceBetween(mind.seenAt, at) > COMPANION.jumpMetres) {
    const crumbs = door ? [...mind.crumbs, ...gateOf(door), ground(at)] : [];
    return { ...mind, crumbs, seenAt: at, droppedAt: at, ...NO_PLAN };
  }
  if (distanceBetween(mind.droppedAt, at) < COMPANION.crumbMetres) return { ...mind, seenAt: at };
  return { ...mind, crumbs: [...mind.crumbs, ground(at)], seenAt: at, droppedAt: at };
}

function withoutPassed(mind: Companion, at: Vec3): Companion {
  const reached = mind.crumbs.findLastIndex((crumb, index) => {
    const beforeGate = mind.crumbs[index + 1]?.isGate === true;
    return !crumb.isGate && distanceBetween(crumb.at, at) < (beforeGate ? COMPANION.gateWithin : COMPANION.pickedWithin);
  });
  return reached < 0 ? mind : { ...mind, crumbs: mind.crumbs.slice(reached + 1), ...NO_PLAN };
}

function placeBeside(at: Vec3, { at: friend, heading, errand, door }: Monster): Vec3 {
  const right = cross(heading, normalize(friend));
  const side = dot(sub(at, friend), right) < 0 ? -1 : 1;
  const isAtDoor = door !== null && (errand === 'summon' || errand === 'enter');
  const behind = isAtDoor ? COMPANION.waitsBehind : COMPANION.behindMetres;
  return add(friend, add(scale(right, side * COMPANION.besideMetres), scale(heading, -behind)));
}

function goalOf(mind: Companion, beside: Vec3, at: Vec3): Vec3 {
  const gate = mind.crumbs.findIndex((crumb) => crumb.isGate);
  const open = gate < 0 ? mind.crumbs : mind.crumbs.slice(0, gate);
  if (gate < 0 && distanceBetween(at, beside) < COMPANION.looksAhead) return beside;
  const near = open.findLast((crumb) => distanceBetween(crumb.at, at) < COMPANION.looksAhead);
  return (near ?? open[0])?.at ?? beside;
}

function planned(mind: Companion, goal: Vec3, { at, terrain }: CompanionWorld): Companion {
  if (mind.planAge < COMPANION.replanSeconds) return mind;
  return { ...mind, path: findPath(terrain, { from: at, to: onSurface(terrain, goal), maxSlope: COMPANION.maxSlope }), waypoint: 1, planAge: 0 };
}

function pastWaypoints(mind: Companion, at: Vec3): Companion {
  const next = mind.path?.waypoints[mind.waypoint];
  return next && distanceBetween(next, at) < COMPANION.arriveMetres ? pastWaypoints({ ...mind, waypoint: mind.waypoint + 1 }, at) : mind;
}

const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export function stepCompanion(before: Companion, world: CompanionWorld, seconds: number): { readonly mind: Companion; readonly walk: Walk } {
  const { at, friend } = world;
  const seen = withoutPassed(withFriendsTrail({ ...before, planAge: before.planAge + seconds }, friend), at);
  if (seen.crumbs[0]?.isGate) return { mind: seen, walk: { toward: sub(seen.crumbs[0].at, at), metresPerSecond: COMPANION.slowest * 2 } };
  const beside = placeBeside(at, friend);
  const isTogether = !seen.crumbs.some((crumb) => crumb.isGate) && distanceBetween(at, friend.at) < COMPANION.looksAhead;
  const apart = distanceBetween(at, beside);
  const isResting = isTogether && apart < (before.isResting ? COMPANION.stirsBeyond : COMPANION.restsWithin);
  if (isResting) return { mind: { ...seen, crumbs: [], ...NO_PLAN, isResting }, walk: { toward: friend.speed > 0 ? friend.heading : sub(friend.door?.here.ground ?? friend.at, at), metresPerSecond: 0 } };
  const mind = pastWaypoints(planned({ ...seen, isResting }, goalOf(seen, beside, at), world), at);
  const next = mind.path?.waypoints[mind.waypoint] ?? goalOf(mind, beside, at);
  const pace = isTogether ? friend.speed + apart * COMPANION.closing : COMPANION.fastest;
  return { mind, walk: { toward: sub(next, at), metresPerSecond: clamped(pace, COMPANION.slowest, COMPANION.fastest) } };
}

export interface KeptOff {
  readonly at: Vec3;
  readonly metres: number;
}

const WALL = 40;

export function keepingOff(terrain: Terrain, places: readonly KeptOff[], from: Vec3): Terrain {
  const walls = places.filter(({ at, metres }) => distanceBetween(at, from) > metres).map(({ at, metres }) => ({ up: normalize(at), nearest: Math.cos(metres / terrain.waterRadius) }));
  if (walls.length === 0) return terrain;
  return { ...terrain, under: (direction) => ({ radius: terrain.under(direction).radius + (walls.some(({ up, nearest }) => dot(up, direction) > nearest) ? WALL : 0) }) };
}

const HOP_METRES = 22;
const MOST_HOPS = 9;

export function wayOut(terrain: Terrain, from: Vec3, heading: Vec3, metres: number): readonly Vec3[] {
  const start = onSurface(terrain, from);
  const goal = onSurface(terrain, add(start, scale(heading, metres * 1.4)));
  let way: readonly Vec3[] = [start];
  for (let hop = 0; hop < MOST_HOPS; hop++) {
    const here = way[way.length - 1]!;
    if (distanceBetween(here, start) >= metres) break;
    const onward = add(here, scale(normalize(sub(goal, here)), HOP_METRES));
    const { waypoints } = findPath(terrain, { from: here, to: onSurface(terrain, onward), maxSlope: COMPANION.maxSlope * 0.7 });
    if (waypoints.length < 2) break;
    way = [...way, ...waypoints.slice(1)];
  }
  return way;
}
