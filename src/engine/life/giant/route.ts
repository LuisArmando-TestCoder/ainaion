/** @central Where the giants walk. One closed journey winds around the whole planet, planned so that the exact opposite side of the world is always free to walk too. The first giant follows it and the second follows its mirror image through the planet's centre, so the two are always as far apart as the world allows and never need to look for each other. The journey keeps clear of every structure by more than half the giants' width, prefers water, low ground and open space, and bends no tighter than a giant can turn. The search moves from stride to stride, not from place to place, and only along strides that a giant could keep walking forever, so it never doubles back or walks into a dead end: where a plan comes out too tight, that place is closed and the journey is planned again from another start; if every plan has such a place, the gentlest is walked. */
import { hurried, mappedPatiently, type Patient } from '../../math/patience.ts';
import { createMinHeap } from '../../math/min-heap.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { Terrain } from '../pathfinding.ts';
import { createNetPatiently, type Net } from '../../math/even-net.ts';
import { GIANT } from './plan.ts';

export interface Obstacle {
  readonly up: Vec3;
  readonly radius: number;
}

export interface RouteFrame {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly right: Vec3;
}

export interface Route {
  readonly metres: number;
  readonly at: (travelled: number) => RouteFrame;
  readonly points: readonly Vec3[];
}

export const ROUTE = {
  splits: 5,
  clearance: 0.17,
  waypoints: 7,
  turnsPlanBy: 0.35,
  closesPlaces: 3,
  passesWithinMetres: 60,
  sharpestBend: 1.2,
  bendCost: 0.03,
  usedCost: 3,
  wanders: 2,
  northernmost: 0.72,
  climbCost: 9,
  highCost: 0.05,
  dryCost: 2.5,
  crowdCost: 2.5,
  roomyMetres: 45,
  spacing: 8,
  smoothPasses: 300,
  pushes: 0.6,
  spare: 1.5,
  tightestTurn: 32,
  avoidsTightMetres: 26,
  mostPlans: 15,
} as const;

export const clearanceMetres = ROUTE.clearance * GIANT.height;

export interface Room {
  readonly clearOf: (up: Vec3) => number;
  readonly nearest: (up: Vec3) => Obstacle | undefined;
}

const ROOM_CELL = 0.05;
const ROOM_BLOCK = 8;

export function roomAround(obstacles: readonly Obstacle[], planetRadius: number): Room {
  const farthestFelt = clearanceMetres + ROUTE.roomyMetres;
  const gap = (up: Vec3, obstacle: Obstacle): number => distanceBetween(up, obstacle.up) * planetRadius - obstacle.radius;
  const gridOf = (cell: number, among: (up: Vec3) => readonly Obstacle[]): ((up: Vec3) => readonly Obstacle[]) => {
    const cells = new Map<number, readonly Obstacle[]>();
    return (up) => {
      const [x, y, z] = [Math.floor(up[0] / cell), Math.floor(up[1] / cell), Math.floor(up[2] / cell)];
      const key = ((x + 64) * 128 + y + 64) * 128 + z + 64;
      const known = cells.get(key);
      if (known) return known;
      const middle: Vec3 = [(x + 0.5) * cell, (y + 0.5) * cell, (z + 0.5) * cell];
      const found = among(up).filter((obstacle) => gap(middle, obstacle) < farthestFelt + cell * planetRadius);
      cells.set(key, found);
      return found;
    };
  };
  const near = gridOf(ROOM_CELL, gridOf(ROOM_CELL * ROOM_BLOCK, () => obstacles));
  return {
    clearOf: (up) => near(up).reduce((least, obstacle) => Math.min(least, gap(up, obstacle)), Infinity),
    nearest: (up) => near(up).reduce<Obstacle | undefined>((best, obstacle) => (!best || gap(up, obstacle) < gap(up, best) ? obstacle : best), undefined),
  };
}

const opposite = (up: Vec3): Vec3 => scale(up, -1);

function walkablePlaces(net: Net, room: Room): readonly boolean[] {
  const free = net.places.map((up) => room.clearOf(up) > clearanceMetres);
  return free.map((isFree, place) => isFree && free[net.opposite[place]!]!);
}

interface Stride {
  readonly from: number;
  readonly to: number;
}

const strideKey = ({ from, to }: Stride): number => from * 65536 + to;

const turnedBack = ({ from, to }: Stride): Stride => ({ from: to, to: from });
const turnedKey = (key: number): number => (key % 65536) * 65536 + Math.floor(key / 65536);

function bendBetween(net: Net, stride: Stride, next: number): number {
  const [before, here, after] = [net.places[stride.from]!, net.places[stride.to]!, net.places[next]!];
  return Math.acos(Math.max(-1, Math.min(1, dot(normalize(tangentPart(sub(here, before), here)), normalize(tangentPart(sub(after, here), here))))));
}

function onwardFrom(net: Net, free: readonly boolean[], stride: Stride): readonly Stride[] {
  return net.links[stride.to]!.filter((next) => free[next] && bendBetween(net, stride, next) <= ROUTE.sharpestBend).map((next) => ({ from: stride.to, to: next }));
}

type Strides = ReadonlyMap<number, readonly Stride[]>;

function* endlessStrides(net: Net, free: readonly boolean[]): Patient<Strides> {
  const all = net.links.flatMap((links, from) => (free[from] ? links.filter((to) => free[to]).map((to) => ({ from, to })) : []));
  yield;
  const onward = new Map(all.map((stride) => [strideKey(stride), onwardFrom(net, free, stride)]));
  yield;
  const reachedFrom = (start: number): Set<number> => {
    const reached = new Set([start]);
    const waiting = [start];
    for (let key = waiting.pop(); key !== undefined; key = waiting.pop()) {
      onward.get(key)!.forEach((next) => {
        const nextKey = strideKey(next);
        if (reached.has(nextKey)) return;
        reached.add(nextKey);
        waiting.push(nextKey);
      });
    }
    return reached;
  };
  const known = new Set<number>();
  let largest: ReadonlySet<number> = new Set();
  for (const stride of all) {
    if (known.has(strideKey(stride))) continue;
    if (all.length - known.size <= largest.size) break;
    yield;
    const ahead = reachedFrom(strideKey(stride));
    yield;
    const behind = reachedFrom(strideKey(turnedBack(stride)));
    const both = new Set([...ahead].filter((key) => behind.has(turnedKey(key))));
    both.forEach((key) => known.add(key));
    if (both.size > largest.size) largest = both;
  }
  return new Map([...largest].map((key) => [key, onward.get(key)!.filter((next) => largest.has(strideKey(next)))]));
}

function waypointsOn(net: Net, strides: Strides, turn: number): readonly number[] {
  const open = net.places.map(() => false);
  strides.forEach((_, key) => (open[key % 65536] = true));
  return Array.from({ length: ROUTE.waypoints }, (_, index) => {
    const around = (2 * Math.PI * index) / ROUTE.waypoints + turn;
    const north = ROUTE.northernmost * Math.sin(ROUTE.wanders * around);
    const ring = Math.sqrt(1 - north * north);
    const wanted: Vec3 = [ring * Math.cos(around), north, ring * Math.sin(around)];
    return net.places.reduce((best, up, place) => (open[place] && (best < 0 || dot(up, wanted) > dot(net.places[best]!, wanted)) ? place : best), -1);
  });
}

interface Search {
  readonly net: Net;
  readonly strides: Strides;
  readonly costOf: (from: number, to: number) => number;
  readonly used: ReadonlySet<number>;
}

function* journeyFrom({ net, strides, costOf, used }: Search, starts: readonly Stride[], toward: number, hasArrived: (stride: Stride) => boolean): Patient<readonly Stride[]> {
  const spent = new Map<number, number>(starts.map((start) => [strideKey(start), 0]));
  const cameFrom = new Map<number, Stride>();
  const heap = createMinHeap<Stride>();
  const estimate = (place: number): number => distanceBetween(net.places[place]!, net.places[toward]!);
  starts.forEach((start) => heap.push(start, estimate(start.to)));
  const settled = new Set<number>();
  for (let stride = heap.pop(); stride !== undefined; stride = heap.pop()) {
    const key = strideKey(stride);
    if (settled.has(key)) continue;
    settled.add(key);
    yield;
    if (cameFrom.has(key) && hasArrived(stride)) {
      const path = [stride];
      for (let before = cameFrom.get(key); before && path.length <= settled.size; before = cameFrom.get(strideKey(before))) path.unshift(before);
      return path;
    }
    for (const next of strides.get(key)!) {
      const nextKey = strideKey(next);
      const total = spent.get(key)! + costOf(next.from, next.to) * (used.has(next.to) ? ROUTE.usedCost : 1) + ROUTE.bendCost * bendBetween(net, stride, next.to) ** 2;
      if (settled.has(nextKey) || total >= (spent.get(nextKey) ?? Infinity)) continue;
      spent.set(nextKey, total);
      cameFrom.set(nextKey, stride);
      heap.push(next, total + estimate(next.to));
    }
  }
  throw new Error('a stride of the giants leads nowhere');
}

function* roundJourney(search: Omit<Search, 'used'>, waypoints: readonly number[], near: number): Patient<readonly number[]> {
  const used = new Set<number>();
  const home = waypoints[0]!;
  const places = [home];
  let starts = [...search.strides.values()].flat().filter(({ from }) => from === home);
  for (const index of waypoints.keys()) {
    const goal = waypoints[index + 1];
    const first = places[1]!;
    const leg = yield* journeyFrom({ ...search, used }, starts, goal ?? home, ({ from, to }) => (goal === undefined ? from === home && to === first : distanceBetween(search.net.places[to]!, search.net.places[goal]!) < near));
    leg.slice(index === 0 ? 0 : 1).forEach(({ to }) => {
      places.push(to);
      used.add(to);
    });
    starts = [leg.at(-1)!];
  }
  return places.slice(0, -2);
}

function respaced(points: readonly Vec3[], metres: number, planetRadius: number): Vec3[] {
  const closed = [...points, points[0]!];
  const reached = [0];
  for (let index = 1; index < closed.length; index++) reached.push(reached[index - 1]! + distanceBetween(closed[index]!, closed[index - 1]!) * planetRadius);
  const whole = reached.at(-1)!;
  const count = Math.max(8, Math.round(whole / metres));
  let segment = 1;
  return Array.from({ length: count }, (_, index) => {
    const wanted = (whole * index) / count;
    while (reached[segment]! < wanted) segment += 1;
    const share = (wanted - reached[segment - 1]!) / (reached[segment]! - reached[segment - 1]! || 1);
    return normalize(add(closed[segment - 1]!, scale(sub(closed[segment]!, closed[segment - 1]!), share)));
  });
}

function pushedClear(up: Vec3, room: Room, planetRadius: number): Vec3 {
  const wanted = clearanceMetres + ROUTE.spare;
  return [1, -1].reduce<Vec3>((place, side) => {
    const seen = scale(place, side);
    const short = wanted - room.clearOf(seen);
    const obstacle = short > 0 ? room.nearest(seen) : undefined;
    if (!obstacle) return place;
    const away = normalize(tangentPart(sub(seen, obstacle.up), seen));
    return scale(normalize(add(seen, scale(away, (short * ROUTE.pushes) / planetRadius))), side);
  }, up);
}

function* smoothed(points: readonly Vec3[], room: Room, planetRadius: number): Patient<Vec3[]> {
  let line = respaced(points, ROUTE.spacing, planetRadius);
  for (let pass = 0; pass < ROUTE.smoothPasses; pass++) {
    const count = line.length;
    const before = line;
    line = line.map((up, index) => {
      const middle = add(before[(index + count - 1) % count]!, before[(index + 1) % count]!);
      return pushedClear(normalize(add(up, scale(middle, 0.5))), room, planetRadius);
    });
    if (pass % 20 === 19) line = respaced(line, ROUTE.spacing, planetRadius);
    yield;
  }
  return line;
}

function curveThrough(points: readonly Vec3[]): Pick<Route, 'at' | 'metres' | 'points'> {
  const count = points.length;
  const metres = count * ROUTE.spacing;
  return {
    points,
    metres,
    at: (travelled) => {
      const place = ((((travelled / metres) % 1) + 1) % 1) * count;
      const index = Math.floor(place) % count;
      const t = place - Math.floor(place);
      const corners = [-1, 0, 1, 2].map((step) => points[(index + step + count) % count]!);
      const shares = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6];
      const slopes = [-((1 - t) ** 2) / 2, (3 * t ** 2 - 4 * t) / 2, (-3 * t ** 2 + 2 * t + 1) / 2, t ** 2 / 2];
      const blended = (weights: readonly number[]): Vec3 => corners.reduce<Vec3>((sum, corner, slot) => add(sum, scale(corner, weights[slot]!)), [0, 0, 0]);
      const up = normalize(blended(shares));
      const ahead = normalize(tangentPart(blended(slopes), up));
      return { up, ahead, right: cross(ahead, up) };
    },
  };
}

export const planRoute = (terrain: Terrain, obstacles: readonly Obstacle[], planetRadius: number, seed: number): Route => hurried(planRoutePatiently(terrain, obstacles, planetRadius, seed));

export function* planRoutePatiently(terrain: Terrain, obstacles: readonly Obstacle[], planetRadius: number, seed: number): Patient<Route> {
  const net = yield* createNetPatiently(ROUTE.splits);
  yield;
  const room = roomAround(obstacles, planetRadius);
  const heights = yield* mappedPatiently(net.places, (up) => terrain.under(up).radius - terrain.waterRadius);
  const worst = (place: number): number => Math.max(0, heights[place]!, heights[net.opposite[place]!]!);
  const crowded = yield* mappedPatiently(net.places, (up) => Math.max(0, 1 - (room.clearOf(up) - clearanceMetres) / ROUTE.roomyMetres) ** 2);
  const crowding = (place: number): number => Math.max(crowded[place]!, crowded[net.opposite[place]!]!);
  const dry = (place: number): number => (heights[place]! > 0 ? 1 : 0) + (heights[net.opposite[place]!]! > 0 ? 1 : 0);
  const climb = (from: number, to: number): number => Math.max(Math.abs(heights[from]! - heights[to]!), Math.abs(heights[net.opposite[from]!]! - heights[net.opposite[to]!]!)) / planetRadius;
  const costOf = (from: number, to: number): number => distanceBetween(net.places[from]!, net.places[to]!) * (1 + ROUTE.dryCost * dry(to) + ROUTE.highCost * worst(to) + ROUTE.crowdCost * crowding(to)) + ROUTE.climbCost * climb(from, to);
  const roomiestFirst = (waypoints: readonly number[]): readonly number[] => {
    const roomiest = waypoints.reduce((best, place, index) => (crowding(place) < crowding(waypoints[best]!) ? index : best), 0);
    return [...waypoints.slice(roomiest), ...waypoints.slice(0, roomiest)];
  };
  yield;
  const everywhere = walkablePlaces(net, room);
  let free = everywhere;
  let gentlest: { readonly route: Route; readonly tight: number } | undefined;
  for (let plan = 0; plan < ROUTE.mostPlans; plan++) {
    const strides = yield* endlessStrides(net, free);
    if (strides.size === 0) break;
    const places = yield* roundJourney({ net, strides, costOf }, roomiestFirst(waypointsOn(net, strides, (seed + plan * ROUTE.turnsPlanBy) % (2 * Math.PI))), ROUTE.passesWithinMetres / planetRadius);
    const route = curveThrough(yield* smoothed(places.map((place) => net.places[place]!), room, planetRadius));
    yield;
    const tight = tightSpots(route);
    yield;
    if (tight.length === 0) return route;
    if (!gentlest || tight.length < gentlest.tight) gentlest = { route, tight: tight.length };
    const closest = Math.cos(ROUTE.avoidsTightMetres / planetRadius);
    const kept = plan % ROUTE.closesPlaces === ROUTE.closesPlaces - 1 ? everywhere : free;
    free = net.places.map((up, place) => kept[place]! && !tight.some((spot) => Math.abs(dot(spot, up)) > closest));
  }
  if (!gentlest) throw new Error('the giants found no way around this planet');
  return gentlest.route;
}

export function turnRadiusAt(route: Route, travelled: number): number {
  return 1 / Math.max(1e-9, distanceBetween(route.at(travelled).ahead, route.at(travelled + 1).ahead));
}

function tightSpots(route: Route): readonly Vec3[] {
  return Array.from({ length: Math.floor(route.metres / 2) }, (_, step) => step * 2).filter((travelled) => turnRadiusAt(route, travelled) < ROUTE.tightestTurn).map((travelled) => route.at(travelled).up);
}

export function mirroredRoute(route: Route): Route {
  return {
    metres: route.metres,
    points: route.points.map(opposite),
    at: (travelled) => {
      const { up, ahead, right } = route.at(travelled);
      return { up: opposite(up), ahead: opposite(ahead), right };
    },
  };
}
