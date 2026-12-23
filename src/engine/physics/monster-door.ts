/** @central Turns the monster's door into a real pair of portals, and shows its body on both sides while it walks through: each copy is cut at the plane of its own portal. */
import type { Capsule } from '../life/creature-shape.ts';
import { monsterCapsules } from '../life/monster-shape.ts';
import type { Door, DoorSpot, Monster } from '../life/monster.ts';
import { add, distanceBetween, dot, mix, type Vec3 } from '../math/vec3.ts';
import { clipPlaneOf, type Passage, passageThrough, type Plane, portalOn, type Portal, type PortalPair } from '../world/portal.ts';

export interface CutCapsule extends Capsule {
  readonly clip: Plane;
}

const STRADDLES_WITHIN = 2.6;
const UNCUT: Plane = [0, 0, 0, 1];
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

const inFront = (plane: Plane, { from, to }: Capsule): boolean => {
  const middle: Vec3 = mix(from, to, 0.5);
  return dot([plane[0], plane[1], plane[2]], middle) + plane[3] > 0;
};

export function monsterShown(monster: Monster): readonly (readonly CutCapsule[])[] {
  const body = monsterCapsules(monster);
  const { door, at } = monster;
  if (!door || distanceBetween(at, door.here.ground) > STRADDLES_WITHIN) return [body.map((capsule) => ({ ...capsule, clip: UNCUT }))];
  const { point } = throughDoor(door);
  const [near, far] = [clipPlaneOf(portalAt(door.here)), clipPlaneOf(portalAt(door.there))];
  return [body.map((capsule) => ({ ...capsule, clip: near })), body.map((capsule) => ({ ...capsule, from: point(capsule.from), to: point(capsule.to), clip: far }))];
}

export function castsShadow(capsule: CutCapsule): boolean {
  return inFront(capsule.clip, capsule);
}
