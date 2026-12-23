/** @central Turns the monster's door into a real pair of portals, and sets its body on both sides while it walks through: each copy is cut at the plane of its own portal. */
import type { Capsule } from '../life/creature-shape.ts';
import type { Door, DoorSpot, Monster } from '../life/monster.ts';
import { carriedSeat, type Seat } from '../life/wendigo-body.ts';
import { add, distanceBetween, dot, mix } from '../math/vec3.ts';
import { clipPlaneOf, OPEN_SPACE, type Passage, passageThrough, type Plane, portalOn, type Portal, type PortalPair } from '../world/portal.ts';

export interface ShownBody {
  readonly seat: Seat;
  readonly clip: Plane;
  readonly capsules: readonly Capsule[];
}

const STRADDLES_WITHIN = 2.6;
const standing = new WeakMap<DoorSpot, Portal>();

function portalAt(spot: DoorSpot): Portal {
  const known = standing.get(spot);
  if (known) return known;
  const portal = portalOn(spot.ground, add(spot.ground, spot.facing));
  standing.set(spot, portal);
  return portal;
}

export function doorPair(door: Door): PortalPair {
  return { near: { ...portalAt(door.here), openness: door.openness }, far: { ...portalAt(door.there), openness: door.openness } };
}

export function throughDoor(door: Door): Passage {
  return passageThrough(portalAt(door.here), portalAt(door.there));
}

const isInFront = (plane: Plane, { from, to }: Capsule): boolean => dot([plane[0], plane[1], plane[2]], mix(from, to, 0.5)) + plane[3] > 0;
const cut = (seat: Seat, clip: Plane, capsules: readonly Capsule[]): ShownBody => ({ seat, clip, capsules: capsules.filter((capsule) => isInFront(clip, capsule)) });

export function bodiesShown({ door, at }: Monster, seat: Seat, capsules: readonly Capsule[]): readonly ShownBody[] {
  if (!door || distanceBetween(at, door.here.ground) > STRADDLES_WITHIN) return [cut(seat, OPEN_SPACE, capsules)];
  const passage = throughDoor(door);
  const beyond = capsules.map((capsule) => ({ ...capsule, from: passage.point(capsule.from), to: passage.point(capsule.to) }));
  return [cut(seat, clipPlaneOf(portalAt(door.here)), capsules), cut(carriedSeat(seat, passage), clipPlaneOf(portalAt(door.there)), beyond)];
}
