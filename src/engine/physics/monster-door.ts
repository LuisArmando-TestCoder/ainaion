/** @central Turns the monster's door into a real pair of portals outlined in ink, and sets its body on both sides while it walks through: each copy is cut at the plane of its own portal. */
import type { Capsule } from '../life/creature-shape.ts';
import type { Door, DoorSpot, Monster } from '../life/monster.ts';
import { carriedSeat, type Seat } from '../life/wendigo-body.ts';
import { add, distanceBetween, dot, mix } from '../math/vec3.ts';
import { clipPlaneOf, OPEN_SPACE, type Passage, passageThrough, type Plane, portalOn, type Portal, type PortalPair } from '../world/portal.ts';

export interface ShownBody {
  readonly seat: Seat;
  readonly through: Passage | null;
  readonly clip: Plane;
  readonly capsules: readonly Capsule[];
}

const STRADDLES_WITHIN = 2.6;
const standing = new WeakMap<DoorSpot, Portal>();

export function doorAt(spot: DoorSpot): Portal {
  const known = standing.get(spot);
  if (known) return known;
  const portal = portalOn(spot.ground, add(spot.ground, spot.facing));
  standing.set(spot, portal);
  return portal;
}

export function doorPair(door: Door): PortalPair {
  const state = { openness: door.openness, isClosing: door.isClosing ?? false, outline: 'ink' } as const;
  return { near: { ...doorAt(door.here), ...state }, far: { ...doorAt(door.there), ...state } };
}

export function throughDoor(door: Door): Passage {
  return passageThrough(doorAt(door.here), doorAt(door.there));
}

const isInFront = (plane: Plane, { from, to }: Capsule): boolean => dot([plane[0], plane[1], plane[2]], mix(from, to, 0.5)) + plane[3] > 0;
const cut = (seat: Seat, through: Passage | null, clip: Plane, capsules: readonly Capsule[]): ShownBody => ({ seat, through, clip, capsules: capsules.filter((capsule) => isInFront(clip, capsule)) });

export function bodiesShown({ door, at }: Monster, seat: Seat, capsules: readonly Capsule[]): readonly ShownBody[] {
  if (!door || distanceBetween(at, door.here.ground) > STRADDLES_WITHIN) return [cut(seat, null, OPEN_SPACE, capsules)];
  const passage = throughDoor(door);
  const beyond = capsules.map((capsule) => ({ ...capsule, from: passage.point(capsule.from), to: passage.point(capsule.to) }));
  return [cut(seat, null, clipPlaneOf(doorAt(door.here)), capsules), cut(carriedSeat(seat, passage), passage, clipPlaneOf(doorAt(door.there)), beyond)];
}
