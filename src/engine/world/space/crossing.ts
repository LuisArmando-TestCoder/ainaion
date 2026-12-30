/** @central The way of a ship through the deep space between two planets. A route runs straight from where the ship leaves to where it arrives, and gives way in time to every body it would graze. The ship leaves as fast as its leap carries it, doubles its speed again and again up to the middle of the way and gives it back in the same measure, so whatever stands near either end is passed slowly enough to be seen. A crossing always lasts `seconds`, and between the planets there are now its speed stays under that of light. */
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Body, StarMap } from './star-map.ts';
import { type PlanetName, type SpacePlace, spacePlace } from './frames.ts';

export const DEEP_CROSSING = {
  seconds: 26,
  metresPerSecond: 24000,
  clears: 1.55,
  alignedWithin: 0.2,
  looksAheadMetres: 400,
  gates: { terra: { leavesAt: 110000, arrivesAt: 120000 }, voluna: { leavesAt: 19000, arrivesAt: 15000 } },
} as const satisfies { readonly gates: Readonly<Record<PlanetName, { readonly leavesAt: number; readonly arrivesAt: number }>> } & Readonly<Record<string, unknown>>;

const HALVINGS = 60;

export interface Route {
  readonly metres: number;
  readonly placeAt: (metres: number) => Vec3;
  readonly wayAt: (metres: number) => Vec3;
}

const swell = (share: number): number => (share * Math.exp(1 - share)) ** 2;

export function routeBetween(from: Vec3, to: Vec3, bodies: readonly Pick<Body, 'at' | 'radius'>[]): Route {
  const metres = distanceBetween(from, to);
  const way = scale(sub(to, from), 1 / metres);
  const givesWay = bodies.flatMap(({ at, radius }) => {
    const along = dot(sub(at, from), way);
    if (along <= 0 || along >= metres) return [];
    const off = sub(add(from, scale(way, along)), at);
    const lacks = DEEP_CROSSING.clears * radius - length(off);
    if (lacks <= 0) return [];
    const aside = length(off) > 1 ? normalize(off) : normalize(cross(way, Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const near = Math.min(along, metres - along);
    return [{ aside: scale(aside, lacks), near, fromStart: along <= metres / 2 }];
  });
  const placeAt = (gone: number): Vec3 => givesWay.reduce((place, { aside, near, fromStart }) => add(place, scale(aside, swell((fromStart ? gone : metres - gone) / near))), add(from, scale(way, gone)));
  return {
    metres,
    placeAt,
    wayAt: (gone) => {
      const behind = Math.max(0, Math.min(gone, metres - DEEP_CROSSING.looksAheadMetres));
      return normalize(sub(placeAt(behind + DEEP_CROSSING.looksAheadMetres), placeAt(behind)));
    },
  };
}

const grownTo = (rate: number, seconds: number): number => (DEEP_CROSSING.metresPerSecond / rate) * Math.expm1(rate * seconds);

export function rateFor(metres: number): number {
  const half = DEEP_CROSSING.seconds / 2;
  let [low, high]: [number, number] = [1e-9, 8];
  for (let halving = 0; halving < HALVINGS; halving++) {
    const middle = (low + high) / 2;
    if (grownTo(middle, half) < metres / 2) low = middle;
    else high = middle;
  }
  return high;
}

export interface Progress {
  readonly metres: number;
  readonly metresPerSecond: number;
}

export function progressAt(metres: number, rate: number, since: number): Progress {
  const left = DEEP_CROSSING.seconds - since;
  const isLeaving = since < left;
  const near = Math.max(0, isLeaving ? since : left);
  const gone = Math.min(metres, grownTo(rate, near));
  return { metres: isLeaving ? gone : metres - gone, metresPerSecond: DEEP_CROSSING.metresPerSecond * Math.exp(rate * near) };
}

export const wayToPlanet = (map: Pick<StarMap, 'seenIn'>, from: SpacePlace, planet: PlanetName): Vec3 => normalize(sub(map.seenIn(spacePlace(planet, [0, 0, 0]), from.frame).at, from.at));

export function spaceGate(map: Pick<StarMap, 'seenIn'>, planet: PlanetName, seenFrom: SpacePlace): SpacePlace {
  const coming = normalize(map.seenIn(seenFrom, planet).at);
  return spacePlace(planet, scale(coming, DEEP_CROSSING.gates[planet].arrivesAt));
}
