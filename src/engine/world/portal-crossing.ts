/** @central Who gets through a door, and when. A door lets a body through as soon as its hole is wide enough for the shoulders and low enough for the feet to step over its sill. Whoever stands in one is asked for through isInUse, so that no door closes on a body. letsThrough is the only place that decides it, for every door in the world, and the hole it reads is the one that is drawn. */
import { add, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { holeOf } from './portal-opening.ts';
import { type Crossing, doorwaysOf, inDoorway, inOpening, inPortal, metresAwayFrom, type DoorOpening, PORTAL, type Portal, type PortalPair, reachesOut, steppedThrough } from './portal.ts';

const sillOf = (portal: DoorOpening): number => {
  const { middle, height } = holeOf(portal);
  return middle - height / 2 + portal.height / 2 - PORTAL.sunk;
};

export function letsThrough(door: DoorOpening): boolean {
  if ((door.openness ?? 1) >= 1) return true;
  return !door.isClosing && holeOf(door).width >= PORTAL.walkerWide && sillOf(door) <= PORTAL.walkerSteps;
}

export function isPassable({ near, far }: PortalPair): boolean {
  return letsThrough(near) && letsThrough(far);
}

export const isInUse = ({ near, far }: PortalPair, bodies: readonly Vec3[]): boolean => bodies.some((middle) => [near, far].some((portal) => metresAwayFrom(portal, middle) < PORTAL.hidesBeside));

export function opened(portal: Portal): Portal {
  const { share, middle, width, height } = holeOf(portal);
  if (portal.mouth !== undefined) return { ...portal, width, height, mouth: portal.mouth * share };
  return { ...portal, origin: add(portal.origin, scale(portal.up, middle)), width, height };
}

export function inHole(portal: Portal, point: Vec3): boolean {
  const door = opened(portal);
  const [across, above] = inPortal(door, point);
  return inOpening(door, [across, above, 0]);
}

export function widened(held: PortalPair | null, now: PortalPair | null): PortalPair | null {
  const isSame = held && now && held.near.origin === now.near.origin && held.far.origin === now.far.origin;
  return isSame && !now.near.isClosing ? now : held;
}

const waistOf = (feet: Vec3): Vec3 => add(feet, scale(normalize(feet), PORTAL.walkerMiddle));

const OWN_EYES_WITHIN = 1;

export function eyeLeading(pair: PortalPair, eye: Vec3, feet: Vec3): Crossing | null {
  if (!isPassable(pair)) return null;
  const waist = waistOf(feet);
  const led = doorwaysOf(pair, eye).find(({ entry }) => {
    const ahead = inPortal(entry, eye)[2];
    const beingAhead = inPortal(entry, waist)[2];
    return inDoorway(opened(entry), waist) && inHole(entry, eye) && beingAhead > ahead && ahead > reachesOut(entry) - PORTAL.thickness && ahead <= reachesOut(entry);
  });
  const isHisOwn = distanceBetween(eye, waist) < OWN_EYES_WITHIN;
  return (led?.entry.mouth === undefined || !isHisOwn ? led : doorwaysOf(pair, waist).find(({ entry }) => entry.origin === led.entry.origin)) ?? null;
}

function isInMouth(portal: Portal, point: Vec3): boolean {
  const [, above, ahead] = inPortal(opened(portal), point);
  return ahead <= 0 && ahead > -2 * portal.mouth! && inOpening(opened(portal), [0, above, 0]);
}

export function crossingOf(pair: PortalPair, before: Vec3, after: Vec3): Crossing | null {
  if (!isPassable(pair)) return null;
  const [from, to] = [waistOf(before), waistOf(after)];
  return doorwaysOf(pair, from).find(({ entry }) => (entry.mouth === undefined ? steppedThrough(opened(entry), from, to) : !isInMouth(entry, from) && isInMouth(entry, to))) ?? null;
}
