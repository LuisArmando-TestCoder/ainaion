/** @central The portals that other people hold open, as this browser shows them. The line says only where the two ends stand; each opens and closes here at the pace of one's own, and only once both of its lands can be stood on and seen. A portal keeps the very same places for as long as it stands, because the rest of the engine knows a portal by them. None opens over somebody, and none closes on somebody: whoever is halfway through when its maker closes it, leaves or loses the line gets out first. A portal that was taken back keeps its seat for as long as closing takes, so nobody can make this browser prepare land after land by changing their mind. Only portals within `noticed` metres are kept, and they join the one list of ways in which a single window is chosen, so a crowd of portals costs rings and never more than one view beyond. */
import { cross, distanceBetween, type Vec3 } from '../engine/math/index.ts';
import type { SharedWay, WayEnd } from '../engine/net/index.ts';
import { isInUse, mouthLike, type Portal, type PortalPair } from '../engine/world/index.ts';
import { PORTAL_MAKING } from './portal-making.ts';

export const SHARED_WAYS = { noticed: 400, plants: 60 } as const;

export interface SharedLands {
  readonly isReady: (pair: PortalPair) => boolean;
  readonly prepare: (pair: PortalPair) => void;
}

export interface SharedWays {
  readonly step: (told: ReadonlyMap<number, SharedWay>, here: Vec3, seconds: number, bodies: readonly Vec3[]) => void;
  readonly pairs: () => readonly PortalPair[];
}

interface Held {
  readonly way: SharedWay;
  readonly pair: PortalPair;
  openness: number;
  isClosing: boolean;
  closingFor: number;
}

const mouthAt = ({ origin, normal, up }: WayEnd): Portal => mouthLike({ origin, normal, up, right: cross(up, normal) });
const metresTo = ({ near, far }: SharedWay, here: Vec3): number => Math.min(distanceBetween(near.origin, here), distanceBetween(far.origin, here));

export const sharedBy = (pair: PortalPair | null): SharedWay | undefined => (pair && !pair.near.isClosing ? pair : undefined);

export function createSharedWays({ isReady, prepare }: SharedLands): SharedWays {
  const held = new Map<number, Held>();
  let here: Vec3 = [0, 0, 0];
  const isNoticed = (way: SharedWay): boolean => metresTo(way, here) < SHARED_WAYS.noticed;
  const take = (holder: number, way: SharedWay): void => {
    if (held.has(holder) || !isNoticed(way)) return;
    const pair = { near: mouthAt(way.near), far: mouthAt(way.far) };
    held.set(holder, { way, pair, openness: 0, isClosing: false, closingFor: 0 });
    prepare(pair);
  };
  const breathe = (holder: number, one: Held, seconds: number, isOccupied: boolean): void => {
    if (!one.isClosing) {
      if (isReady(one.pair) && (one.openness > 0 || !isOccupied)) one.openness = Math.min(1, one.openness + seconds / PORTAL_MAKING.opensIn);
      return;
    }
    one.openness = Math.max(0, one.openness - seconds / PORTAL_MAKING.closesIn);
    one.closingFor += seconds;
    if (one.closingFor >= PORTAL_MAKING.closesIn) held.delete(holder);
  };
  return {
    step: (told, at, seconds, bodies) => {
      here = at;
      told.forEach((way, holder) => take(holder, way));
      for (const [holder, one] of [...held]) {
        const isOccupied = isInUse(one.pair, bodies);
        const isTakenBack = told.get(holder) !== one.way || !isNoticed(one.way);
        one.isClosing ||= isTakenBack && !(isOccupied && one.openness > 0);
        breathe(holder, one, seconds, isOccupied);
      }
    },
    pairs: () => [...held.values()].filter(({ openness }) => openness > 0).toSorted((a, b) => metresTo(a.way, here) - metresTo(b.way, here)).map(({ pair: { near, far }, openness, isClosing }) => ({ near: { ...near, openness, isClosing }, far: { ...far, openness, isClosing } })),
  };
}
