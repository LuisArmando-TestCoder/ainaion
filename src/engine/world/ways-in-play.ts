/** @central Which way between two places shows its other side now. Every way that is open is listed once, by whoever opens it: garden doors, temples, the monster's door, a pair made by hand, the caves, the rift to another planet. Only one way is looked through at a time: the one close enough to step through, else the nearest one with any part in the picture, else the nearest. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { SeesBall } from './in-view.ts';
import { type PortalPair, portalReach } from './portal.ts';

export const WAYS_IN_PLAY = { beside: 9, touching: 3.5, seen: 260 } as const;

export type OpenWay = PortalPair | null;

export interface Looking {
  readonly here: Vec3;
  readonly eye: Vec3;
  readonly sees: SeesBall;
}

const metresTo = ({ near, far }: PortalPair, from: Vec3): number => Math.min(distanceBetween(near.origin, from), distanceBetween(far.origin, from));

const isInPicture = ({ near, far }: PortalPair, eye: Vec3, sees: SeesBall): boolean =>
  [near, far].some((portal) => distanceBetween(portal.origin, eye) < WAYS_IN_PLAY.seen && sees(portal.origin, portalReach(portal)));

const nearestOf = (ways: readonly PortalPair[], here: Vec3): PortalPair | null => ways.reduce<PortalPair | null>((nearest, way) => (!nearest || metresTo(way, here) < metresTo(nearest, here) ? way : nearest), null);

export function wayInPlay(open: readonly OpenWay[], { here, eye, sees }: Looking): PortalPair | null {
  const ways = open.filter((way): way is PortalPair => way !== null);
  const beside = nearestOf(ways, here);
  if (!beside) return null;
  const seen = ways.filter((way) => isInPicture(way, eye, sees));
  const away = metresTo(beside, here);
  if (away < WAYS_IN_PLAY.touching || (away < WAYS_IN_PLAY.beside && (seen.length === 0 || seen.includes(beside)))) return beside;
  return nearestOf(seen, here) ?? beside;
}
