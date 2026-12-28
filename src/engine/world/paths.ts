/** @central The paths that join the meadows to each other and wind through the sand grass. Resting places are spread over the green and over the thickest sand grass; each is joined to its closest neighbours along the easiest walk over an even net of places, and a walk may borrow one that is already trodden. The line is then smoothed and nudged around rocks, and any stretch that would still touch a structure, a rock or the water is left out, so a path that exists is always clear. */
import { hurried, type Patient } from '../math/patience.ts';
import { createNetPatiently, type Net } from '../math/even-net.ts';
import { createMinHeap } from '../math/min-heap.ts';
import { add, distanceBetween, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import type { Clearance } from './forest.ts';
import { gradientNoise3 } from './noise.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { sandGrassAt } from './wild-turf.ts';
import { inPillarField } from './sand-landmarks.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const PATHS = {
  netSplits: 6,
  restsAmong: 10242,
  restMetres: 50,
  joinsWithin: 170,
  dearestDetour: 5,
  greenest: 0.85,
  thickest: 0.7,
  openSand: 0.985,
  walkable: 0.6,
  aboveSea: 0.9,
  roomMetres: 2,
  climbCost: 5,
  windMetres: 34,
  windCost: 1.8,
  windSalt: 244,
  bareSandCost: 2.4,
  troddenShare: 0.35,
  stepMetres: 3,
  smoothPasses: 50,
  shortestMetres: 14,
  treesBeside: 0.8,
  viewSteps: 5,
} as const;

export interface Path {
  readonly points: readonly Vec3[];
  readonly metres: number;
}

export interface PathGround {
  readonly isClear: Clearance;
  readonly aside: (direction: Vec3, metres: number) => Vec3;
}

const DRY = TERRAIN.seaLevel + PATHS.aboveSea;
const metresBetween = (a: Vec3, b: Vec3): number => distanceBetween(a, b) * PLANET.radius;
const between = (a: Vec3, b: Vec3, share: number): Vec3 => normalize(add(scale(a, 1 - share), scale(b, share)));
const linkKey = (a: number, b: number): number => Math.min(a, b) * 65536 + Math.max(a, b);

interface Place {
  readonly isOpen: boolean;
  readonly height: number;
  readonly dear: number;
  readonly rests: boolean;
}

function windingAt(up: Vec3, seed: number): number {
  const across = PLANET.radius / PATHS.windMetres;
  return PATHS.windCost * Math.max(0, 0.3 + gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + PATHS.windSalt));
}

function placeAt(planet: Planet, ground: PathGround, up: Vec3): Place {
  const radius = surfaceRadius(planet, up);
  const height = radius - PLANET.radius;
  const closed: Place = { isOpen: false, height, dear: 0, rests: false };
  if (height < DRY) return closed;
  const { sand, meadow } = biomeAt(scale(up, radius), up, planet.seed);
  if (sand + meadow < PATHS.walkable || !ground.isClear(up, PATHS.roomMetres) || inPillarField(up, planet.seed)) return closed;
  const grassy = sandGrassAt(up, planet.seed, planet.recipe.shape.radius);
  return { isOpen: true, height, dear: 1 + windingAt(up, planet.seed) + PATHS.bareSandCost * sand * (1 - grassy), rests: meadow > PATHS.greenest || (sand > PATHS.greenest && grassy > PATHS.thickest) };
}

function* restingPlaces(net: Net, placeOf: (index: number) => Place): Patient<readonly number[]> {
  const closest = Math.cos(PATHS.restMetres / PLANET.radius);
  const rests: number[] = [];
  for (const [index, up] of net.places.slice(0, PATHS.restsAmong).entries()) {
    if (rests.every((other) => dot(net.places[other]!, up) < closest) && placeOf(index).rests) rests.push(index);
    yield;
  }
  return rests;
}

function neighbours(net: Net, rests: readonly number[]): readonly (readonly [number, number])[] {
  const away = (a: number, b: number): number => metresBetween(net.places[a]!, net.places[b]!);
  return rests.flatMap((a, index) => rests.slice(index + 1).filter((b) => {
    const metres = away(a, b);
    return metres < PATHS.joinsWithin && !rests.some((c) => c !== a && c !== b && Math.max(away(a, c), away(b, c)) < metres);
  }).map((b) => [a, b] as const));
}

function* walkBetween(net: Net, placeOf: (index: number) => Place, trodden: ReadonlySet<number>, from: number, to: number): Patient<readonly number[] | undefined> {
  const spent = new Map([[from, 0]]);
  const cameFrom = new Map<number, number>();
  const settled = new Set<number>();
  const open = createMinHeap<number>();
  const estimate = (place: number): number => metresBetween(net.places[place]!, net.places[to]!);
  const most = estimate(from) * PATHS.dearestDetour;
  open.push(from, 0);
  for (let place = open.pop(); place !== undefined; place = open.pop()) {
    if (settled.has(place)) continue;
    settled.add(place);
    yield;
    if (place === to) {
      const walk = [to];
      for (let before = cameFrom.get(to); before !== undefined; before = cameFrom.get(before)) walk.unshift(before);
      return walk;
    }
    const here = placeOf(place);
    for (const next of net.links[place]!) {
      const there = placeOf(next);
      if (!there.isOpen || settled.has(next)) continue;
      const metres = metresBetween(net.places[place]!, net.places[next]!);
      const cost = (metres * there.dear + PATHS.climbCost * Math.abs(there.height - here.height)) * (trodden.has(linkKey(place, next)) ? PATHS.troddenShare : 1);
      const total = spent.get(place)! + cost;
      if (total > most || total >= (spent.get(next) ?? Infinity)) continue;
      spent.set(next, total);
      cameFrom.set(next, place);
      open.push(next, total + estimate(next) * PATHS.troddenShare);
    }
  }
  return undefined;
}

function chainsOf(trodden: ReadonlySet<number>): readonly (readonly number[])[] {
  const beside = new Map<number, number[]>();
  for (const key of trodden) {
    const [a, b] = [Math.floor(key / 65536), key % 65536];
    beside.set(a, [...(beside.get(a) ?? []), b]);
    beside.set(b, [...(beside.get(b) ?? []), a]);
  }
  const left = new Set(trodden);
  const follow = (start: number, second: number): number[] => {
    const chain = [start, second];
    left.delete(linkKey(start, second));
    for (let here = second; beside.get(here)!.length === 2; ) {
      const next = beside.get(here)!.find((place) => left.has(linkKey(here, place)));
      if (next === undefined) break;
      left.delete(linkKey(here, next));
      chain.push(next);
      here = next;
    }
    return chain;
  };
  return [...beside].filter(([, links]) => links.length !== 2).flatMap(([start, links]) => links.filter((next) => left.has(linkKey(start, next))).map((next) => (left.has(linkKey(start, next)) ? follow(start, next) : []))).filter((chain) => chain.length > 1);
}

function* smoothed(points: readonly Vec3[], ground: PathGround): Patient<readonly Vec3[]> {
  let line = points.slice(1).flatMap((point, index) => {
    const before = points[index]!;
    const steps = Math.max(1, Math.round(metresBetween(before, point) / PATHS.stepMetres));
    return Array.from({ length: steps }, (_, step) => between(before, point, step / steps));
  });
  line.push(points.at(-1)!);
  for (let pass = 0; pass < PATHS.smoothPasses; pass++) {
    const before = line;
    const isLast = pass % 10 === 9;
    line = before.map((point, index) => {
      if (index === 0 || index === before.length - 1) return point;
      const eased = between(point, between(before[index - 1]!, before[index + 1]!, 0.5), 0.6);
      return isLast ? ground.aside(eased, PATHS.roomMetres) : eased;
    });
    yield;
  }
  return line;
}

function clearStretches(points: readonly Vec3[], fits: (up: Vec3) => boolean): readonly (readonly Vec3[])[] {
  const stretches: Vec3[][] = [[]];
  for (const point of points) {
    if (fits(point)) stretches.at(-1)!.push(point);
    else if (stretches.at(-1)!.length > 0) stretches.push([]);
  }
  return stretches.filter(({ length }) => length > 1);
}

export type PathLand = 'meadow' | 'sand';

export function pathViewNear(paths: readonly Path[], planet: Planet, from: Vec3, land: PathLand): { readonly at: Vec3; readonly toward: Vec3 } | undefined {
  const suits = (up: Vec3): boolean => {
    const { sand, meadow } = biomeAt(scale(up, surfaceRadius(planet, up)), up, planet.seed);
    return land === 'meadow' ? meadow > PATHS.greenest : sand > PATHS.openSand && sandGrassAt(up, planet.seed, planet.recipe.shape.radius) > PATHS.thickest;
  };
  const stretches = paths.flatMap(({ points }) => points.slice(PATHS.viewSteps).map((toward, index) => ({ at: points[index]!, toward, along: points.slice(index, index + PATHS.viewSteps) })));
  return stretches.sort((a, b) => dot(b.at, from) - dot(a.at, from)).find(({ along }) => along.every(suits));
}

const metresAlong = (points: readonly Vec3[]): number => points.slice(1).reduce((sum, point, index) => sum + metresBetween(points[index]!, point), 0);

export const createPaths = (planet: Planet, ground: PathGround): readonly Path[] => hurried(createPathsPatiently(planet, ground));

export function* createPathsPatiently(planet: Planet, ground: PathGround): Patient<readonly Path[]> {
  const net = yield* createNetPatiently(PATHS.netSplits);
  yield;
  const known: Place[] = [];
  const placeOf = (index: number): Place => (known[index] ??= placeAt(planet, ground, net.places[index]!));
  const trodden = new Set<number>();
  for (const [from, to] of neighbours(net, yield* restingPlaces(net, placeOf))) {
    const walk = yield* walkBetween(net, placeOf, trodden, from, to);
    walk?.slice(1).forEach((place, index) => trodden.add(linkKey(walk[index]!, place)));
  }
  const fits = (up: Vec3): boolean => surfaceRadius(planet, up) - PLANET.radius > DRY && ground.isClear(up, PATHS.roomMetres * 0.75);
  const stretches: (readonly Vec3[])[] = [];
  for (const chain of chainsOf(trodden)) stretches.push(...clearStretches(yield* smoothed(chain.map((place) => net.places[place]!), ground), fits));
  return stretches
    .map((points) => ({ points, metres: metresAlong(points) }))
    .filter(({ metres }) => metres > PATHS.shortestMetres);
}
