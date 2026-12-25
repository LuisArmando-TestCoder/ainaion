/** @central Who gets through a door, and when. A door lets a body through as soon as its hole is wide enough for the shoulders and low enough for the feet to step over its sill. letsThrough is the only place that decides it, for every door in the world, and the hole it reads is the one that is drawn. */
import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { holeOf } from './portal-opening.ts';
import { type Crossing, doorwaysOf, inDoorway, inOpening, inPortal, type DoorOpening, PORTAL, type Portal, type PortalPair, steppedThrough } from './portal.ts';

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

export function opened(portal: Portal): Portal {
  const { middle, width, height } = holeOf(portal);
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

export function eyeLeading(pair: PortalPair, eye: Vec3, feet: Vec3): Crossing | null {
  if (!isPassable(pair)) return null;
  const waist = waistOf(feet);
  return doorwaysOf(pair).find(({ entry }) => {
    const ahead = inPortal(entry, eye)[2];
    const beingAhead = inPortal(entry, waist)[2];
    return inDoorway(opened(entry), waist) && inHole(entry, eye) && beingAhead > ahead && ahead > 0 && ahead <= PORTAL.thickness;
  }) ?? null;
}

export function crossingOf(pair: PortalPair, before: Vec3, after: Vec3): Crossing | null {
  if (!isPassable(pair)) return null;
  return doorwaysOf(pair).find((doorway) => steppedThrough(opened(doorway.entry), waistOf(before), waistOf(after))) ?? null;
}
