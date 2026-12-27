/** @central How far away something looks when a portal stands open. Whoever looks through a door sees what is beyond as if standing before the other door, so every distance that decides whether or how finely something is drawn is the shortest of the straight one and the ones through the doors. A door too far away to be seen is no way to look: it changes nothing. */
import { distanceBetween, type Vec3 } from '../math/index.ts';
import { doorwaysOf, inPortal, passageThrough, PORTAL, type PortalPair } from './portal.ts';

export function eyesThrough(eye: Vec3, pair: PortalPair | null): readonly Vec3[] {
  if (!pair || pair.near.openness === 0) return [eye];
  const before = doorwaysOf(pair, eye).filter(({ entry }) => inPortal(entry, eye)[2] > 0 && distanceBetween(entry.origin, eye) <= PORTAL.farthestSeen);
  return [eye, ...before.map(({ entry, exit }) => passageThrough(entry, exit).point(eye))];
}

export const metresFromNearest = (eyes: readonly Vec3[], at: Vec3): number => Math.min(...eyes.map((eye) => distanceBetween(eye, at)));

export function nearestOf(eyes: readonly Vec3[], at: Vec3): number {
  const metres = eyes.map((eye) => distanceBetween(eye, at));
  return metres.indexOf(Math.min(...metres));
}
