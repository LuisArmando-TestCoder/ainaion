/** @central A body halfway through a door, as whoever watches it must see it: the part before the door here, and the rest where it comes out. Both halves are the same body, each cut at the plane of its own end, so they meet without a gap and it makes no difference on which side the body counts as standing. `gatesAt` says the same thing to the net layer, which knows no portals. */
import type { BodyPose } from '../engine/body/index.ts';
import type { Vec3 } from '../engine/math/index.ts';
import { carriedPerson, type Gate, type Person } from '../engine/net/index.ts';
import { clipPlaneOf, type Crossing, doorwaysOf, inDoorway, inPortal, OPEN_SPACE, passageThrough, type Plane, PORTAL, type Portal, type PortalPair } from '../engine/world/index.ts';

export interface Half {
  readonly person: Person;
  readonly clip: Plane;
}

const metresBefore = (portal: Portal, place: Vec3): number => inPortal(portal, place)[2];

function doorwaysAt(ways: readonly PortalPair[], place: Vec3): readonly Crossing[] {
  return ways.filter(({ near }) => near.openness !== 0).flatMap((pair) => {
    const before = doorwaysOf(pair, place).filter(({ entry }) => inDoorway(entry, place));
    return before.toSorted((a, b) => metresBefore(b.entry, place) - metresBefore(a.entry, place)).slice(0, 1);
  });
}

export const gatesAt = (ways: readonly PortalPair[], place: Vec3): readonly Gate[] => doorwaysAt(ways, place).map(({ entry, exit }) => ({
  there: passageThrough(entry, exit),
  back: passageThrough(exit, entry),
  isThere: (carried) => metresBefore(exit, carried) > 0,
}));

const touches = (entry: Portal, pose: BodyPose): boolean => Object.values(pose).some((joint) => metresBefore(entry, joint) < PORTAL.thickness);

export function halvesOf(person: Person, ways: readonly PortalPair[]): readonly Half[] {
  const doorway = doorwaysAt(ways, person.pose.pelvis).find(({ entry }) => touches(entry, person.pose));
  if (!doorway) return [{ person, clip: OPEN_SPACE }];
  const { entry, exit } = doorway;
  return [{ person, clip: clipPlaneOf(entry) }, { person: carriedPerson(person, passageThrough(entry, exit)), clip: clipPlaneOf(exit) }];
}
