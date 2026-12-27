/** @central Which way between two places shows its other side now. Every way that is open is listed once, by whoever opens it: garden doors, temples, the monster's door, a pair made by hand, the caves, the rift to another planet. Only one way is looked through at a time: the one close enough to step through, else the one before the eyes, else the nearest. */
import { distanceBetween, dot, normalize, sub, type Vec3 } from '../math/vec3.ts';
import type { PortalPair } from './portal.ts';

export const WAYS_IN_PLAY = { beside: 9, touching: 3.5, seen: 260, within: 0.6 } as const;

export type OpenWay = PortalPair | null;

export interface Looking {
  readonly here: Vec3;
  readonly eye: Vec3;
  readonly target: Vec3;
}

const metresTo = ({ near, far }: PortalPair, from: Vec3): number => Math.min(distanceBetween(near.origin, from), distanceBetween(far.origin, from));

const isFaced = ({ near, far }: PortalPair, eye: Vec3, gaze: Vec3): boolean =>
  [near, far].some(({ origin }) => {
    const away = distanceBetween(origin, eye);
    return away < WAYS_IN_PLAY.seen && dot(sub(origin, eye), gaze) > away * WAYS_IN_PLAY.within;
  });

const nearestOf = (ways: readonly PortalPair[], here: Vec3): PortalPair | null => ways.reduce<PortalPair | null>((nearest, way) => (!nearest || metresTo(way, here) < metresTo(nearest, here) ? way : nearest), null);

export function wayInPlay(open: readonly OpenWay[], { here, eye, target }: Looking): PortalPair | null {
  const ways = open.filter((way): way is PortalPair => way !== null);
  const beside = nearestOf(ways, here);
  if (!beside) return null;
  const gaze = normalize(sub(target, eye));
  const faced = ways.filter((way) => isFaced(way, eye, gaze));
  const away = metresTo(beside, here);
  if (away < WAYS_IN_PLAY.touching || (away < WAYS_IN_PLAY.beside && (faced.length === 0 || faced.includes(beside)))) return beside;
  return nearestOf(faced, here) ?? beside;
}
