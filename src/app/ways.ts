/** @central Where portals made by hand can lead. Every way is a place the world already has, found once from home, so the same world always offers the same ways. Each is made ready a little at a time, with its trees planted and a level spot found to step out on; a place without room is simply not offered. `last` is no place of its own: it is wherever the entrance before stood, which joins any two spots one has walked to. */
import { normalize, type Patient, sub, type Vec3 } from '../engine/math/index.ts';
import { type Footing, type Portal, portalNear, ringAround } from '../engine/world/index.ts';

export const FOUND_WAYS = ['garden', 'wood', 'sand', 'snow', 'canyon', 'mountain', 'temple', 'sierra', 'water', 'tree'] as const;
export type FoundWay = (typeof FOUND_WAYS)[number];
export const WAYS = ['last', ...FOUND_WAYS] as const;
export type Way = (typeof WAYS)[number];

export const isWay = (name: string | undefined): name is Way => WAYS.some((way) => way === name);

export interface Viewpoint {
  readonly at: Vec3;
  readonly toward: Vec3;
}

export interface WayFinders {
  readonly home: Vec3;
  readonly find: Readonly<Record<FoundWay, (from: Vec3) => Patient<Viewpoint | undefined>>>;
  readonly plantAround: (direction: Vec3, metres: number) => Patient<void>;
  readonly footingAt: (place: Vec3) => Footing;
  readonly isFree: (direction: Vec3, way: FoundWay) => boolean;
  readonly others: () => readonly Portal[];
}

const PLANTED_METRES = 60;
const OUTLOOK = { metres: 14, bearings: 12, rises: 3 } as const;

export function outlookFrom(at: Vec3, { under }: Pick<Footing, 'under'>): Viewpoint {
  const here = normalize(at);
  const risesTo = (direction: Vec3): number => Math.abs(under(direction).radius - under(here).radius - OUTLOOK.rises);
  const best = ringAround(here, OUTLOOK.metres, OUTLOOK.bearings).reduce((chosen, next) => (risesTo(next) < risesTo(chosen) ? next : chosen));
  return { at: here, toward: sub(best, here) };
}

export interface Ways {
  readonly prepare: () => Patient<void>;
  readonly ready: () => ReadonlyMap<FoundWay, Portal>;
}

export function createWays({ home, find, plantAround, footingAt, isFree, others }: WayFinders): Ways {
  const ready = new Map<FoundWay, Portal>();
  return {
    prepare: function* () {
      for (const way of FOUND_WAYS) {
        if (ready.has(way)) continue;
        const view = yield* find[way](home);
        if (!view) continue;
        yield* plantAround(normalize(view.at), PLANTED_METRES);
        yield;
        const portal = portalNear(view.at, view.toward, footingAt(view.at), [...others(), ...ready.values()], (direction) => isFree(direction, way));
        if (portal) ready.set(way, portal);
      }
    },
    ready: () => ready,
  };
}
