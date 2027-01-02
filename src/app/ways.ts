/** @central Where portals made by hand can lead: to the places the being has visited, on either planet, and to nothing it has not seen. `reach` in FOUND_LANDS says how near the being must have come to the outlook of a place for it to count. What is remembered of a visit is where the being stood, and the portal opens at the outlook nearest to there. Each way is made ready a little at a time, with its trees planted and a level spot found to step out on; a place without room is simply not offered. A place that was far when it was last looked for is not looked for again until the being could have come near it. `last` is no place of its own: it is wherever the entrance before stood, which joins any two spots one has walked to. */
import { distanceBetween, normalize, type Awaiting, type Patient, sub, type Vec3 } from '../engine/math/index.ts';
import { type Footing, PLANET, type Portal, portalNear, ringAround, VOLUNA_LANDMARKS } from '../engine/world/index.ts';
import type { PlanetName } from './planets.ts';

export const FOUND_WAYS = ['grass', 'garden', 'wood', 'sand', 'snow', 'canyon', 'mountain', 'temple', 'sierra', 'water', 'tree', 'ruins', 'pillars', 'jungle', 'giant-forest', 'prairie', 'salt', 'cave', 'roots', ...VOLUNA_LANDMARKS] as const;
export type FoundWay = (typeof FOUND_WAYS)[number];
export const WAYS = ['last', ...FOUND_WAYS] as const;
export type Way = (typeof WAYS)[number];

export const isWay = (name: string | undefined): name is Way => WAYS.some((way) => way === name);

export const FOUND_LANDS = {
  grass: { planet: 'terra', reach: 25 },
  garden: { planet: 'terra', reach: 40 },
  wood: { planet: 'terra', reach: 40 },
  sand: { planet: 'terra', reach: 25 },
  snow: { planet: 'terra', reach: 25 },
  canyon: { planet: 'terra', reach: 90 },
  mountain: { planet: 'terra', reach: 110 },
  temple: { planet: 'terra', reach: 120 },
  sierra: { planet: 'terra', reach: 90 },
  water: { planet: 'terra', reach: 40 },
  tree: { planet: 'terra', reach: 170 },
  ruins: { planet: 'terra', reach: 40 },
  pillars: { planet: 'terra', reach: 40 },
  jungle: { planet: 'voluna', reach: 200 },
  'giant-forest': { planet: 'voluna', reach: 200 },
  prairie: { planet: 'voluna', reach: 400 },
  salt: { planet: 'voluna', reach: 400 },
  cave: { planet: 'voluna', reach: 40 },
  roots: { planet: 'voluna', reach: 40 },
  fortress: { planet: 'voluna', reach: 260 },
  'stone-bridge': { planet: 'voluna', reach: 80 },
  'arched-bridge': { planet: 'voluna', reach: 45 },
  'railed-bridge': { planet: 'voluna', reach: 30 },
  'plank-bridge': { planet: 'voluna', reach: 20 },
  waterfall: { planet: 'voluna', reach: 40 },
  spring: { planet: 'voluna', reach: 30 },
  river: { planet: 'voluna', reach: 50 },
  estuary: { planet: 'voluna', reach: 60 },
  'golden-valley': { planet: 'voluna', reach: 100 },
  chalet: { planet: 'voluna', reach: 60 },
  airship: { planet: 'voluna', reach: 400 },
  'autumn-crown': { planet: 'voluna', reach: 60 },
  'misty-coast': { planet: 'voluna', reach: 100 },
  thicket: { planet: 'voluna', reach: 25 },
  peak: { planet: 'voluna', reach: 60 },
} as const satisfies Readonly<Record<FoundWay, { readonly planet: PlanetName; readonly reach: number }>>;
export type VolunaWay = { [Name in FoundWay]: (typeof FOUND_LANDS)[Name]['planet'] extends 'voluna' ? Name : never }[FoundWay];

export interface Viewpoint {
  readonly at: Vec3;
  readonly toward: Vec3;
}

export interface Visit {
  readonly way: FoundWay;
  readonly from: Vec3;
}

export interface WayFinders {
  readonly home: Vec3;
  readonly find: Readonly<Record<FoundWay, (from: Vec3) => Patient<Viewpoint | undefined>>>;
  readonly plantAround: (direction: Vec3, metres: number, planet: PlanetName) => Awaiting<void>;
  readonly footingAt: (place: Vec3) => Footing;
  readonly isFree: (direction: Vec3, way: FoundWay) => boolean;
  readonly isLandOpen: (planet: PlanetName) => boolean;
  readonly others: () => readonly Portal[];
}

export type Outlooks = WayFinders['find'];

const PLANTED_METRES: Readonly<Record<PlanetName, number>> = { terra: 60, voluna: 16 };
const NOTICES_EVERY = 20;
const OUTLOOK = { metres: 14, bearings: 12, rises: 3 } as const;

export function outlookFrom(at: Vec3, { under }: Pick<Footing, 'under'>): Viewpoint {
  const here = normalize(at);
  const risesTo = (direction: Vec3): number => Math.abs(under(direction).radius - under(here).radius - OUTLOOK.rises);
  const best = ringAround(here, OUTLOOK.metres, OUTLOOK.bearings).reduce((chosen, next) => (risesTo(next) < risesTo(chosen) ? next : chosen));
  return { at: here, toward: sub(best, here) };
}

export interface Standing {
  readonly at: Vec3;
  readonly planet: PlanetName;
}

export interface Ways {
  readonly workWanted: (standing: Standing | undefined, isPreparing: boolean) => Awaiting<void> | undefined;
  readonly ready: () => ReadonlyMap<FoundWay, Portal>;
  readonly record: () => readonly Visit[];
  readonly resume: (visits: readonly Visit[]) => void;
}

const metresOver = (one: Vec3, other: Vec3): number => distanceBetween(normalize(one), normalize(other)) * PLANET.radius;
const metresBetween: Readonly<Record<PlanetName, (one: Vec3, other: Vec3) => number>> = { terra: metresOver, voluna: distanceBetween };

export function createWays({ home, find, plantAround, footingAt, isFree, isLandOpen, others }: WayFinders): Ways {
  const visited = new Map<FoundWay, Vec3>();
  const tried = new Set<FoundWay>();
  const ready = new Map<FoundWay, Portal>();
  const searched = new Map<FoundWay, { readonly from: Vec3; readonly metres: number }>();
  let noticedAt: Vec3 | undefined;
  let isAtWork = false;

  function* notice(standing: Standing): Awaiting<void> {
    for (const way of FOUND_WAYS) {
      const { planet, reach } = FOUND_LANDS[way];
      const before = searched.get(way);
      const isStillFar = before !== undefined && metresBetween[planet](before.from, standing.at) < before.metres - reach;
      if (visited.has(way) || planet !== standing.planet || isStillFar) continue;
      const view = yield* find[way](standing.at);
      const metres = view ? metresBetween[planet](view.at, standing.at) : Infinity;
      searched.set(way, { from: standing.at, metres });
      if (metres < reach) visited.set(way, standing.at);
      yield;
    }
  }
  const untried = (): readonly Visit[] => [...visited].map(([way, from]) => ({ way, from })).filter(({ way }) => !tried.has(way) && isLandOpen(FOUND_LANDS[way].planet));
  function* prepare({ way, from }: Visit): Awaiting<void> {
    tried.add(way);
    const view = yield* find[way](from);
    if (!view) return;
    const { planet } = FOUND_LANDS[way];
    yield* plantAround(normalize(view.at), PLANTED_METRES[planet], planet);
    yield;
    const portal = portalNear(view.at, view.toward, footingAt(view.at), [...others(), ...ready.values()], (direction) => isFree(direction, way));
    if (portal) ready.set(way, portal);
  }
  function* workOn(places: readonly Standing[], isPreparing: boolean): Awaiting<void> {
    isAtWork = true;
    try {
      for (const place of places) yield* notice(place);
      if (isPreparing) for (const visit of untried()) yield* prepare(visit);
    } finally {
      isAtWork = false;
    }
  }

  return {
    workWanted: (standing, isPreparing) => {
      if (isAtWork) return undefined;
      const isNew = standing !== undefined && (!noticedAt || distanceBetween(noticedAt, standing.at) > NOTICES_EVERY);
      if (!isNew && !(isPreparing && untried().length > 0)) return undefined;
      const places: readonly Standing[] = isNew ? [...(noticedAt ? [] : [{ at: home, planet: 'terra' } as const]), standing] : [];
      if (isNew) noticedAt = standing.at;
      return workOn(places, isPreparing);
    },
    ready: () => ready,
    record: () => [...visited].map(([way, from]) => ({ way, from })),
    resume: (visits) => visits.forEach(({ way, from }) => visited.set(way, from)),
  };
}
