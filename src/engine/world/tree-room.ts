/** @central The room flyers leave the tree of light: an upright capsule round its trunk, as tall as the light that escapes to space, and a ring of capsules round the torus of the crown. */
import type { Capsule } from '../math/capsule.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { GLOW_TREE, inTreeFrame, type TreeSite } from './glow-tree.ts';

export const TREE_ROOM = { crownSides: 8, crownHeight: 222, crownRing: 100, crownRadius: 115, plumeRadius: 130, trunkTall: 60, trunkRoom: 12 } as const;

export function trunkRoom({ base, up }: TreeSite): Capsule {
  return { from: base, to: add(base, scale(up, TREE_ROOM.trunkTall)), radius: TREE_ROOM.trunkRoom };
}

export function treeRooms(site: TreeSite): readonly Capsule[] {
  const corner = (index: number): Vec3 => {
    const angle = (index / TREE_ROOM.crownSides) * 2 * Math.PI;
    return inTreeFrame(site, [Math.cos(angle) * TREE_ROOM.crownRing, TREE_ROOM.crownHeight, Math.sin(angle) * TREE_ROOM.crownRing]);
  };
  const trunk: Capsule = { from: site.base, to: inTreeFrame(site, [0, GLOW_TREE.spaceHeight, 0]), radius: TREE_ROOM.plumeRadius };
  return [trunk, ...Array.from({ length: TREE_ROOM.crownSides }, (_, index) => ({ from: corner(index), to: corner(index + 1), radius: TREE_ROOM.crownRadius }))];
}
