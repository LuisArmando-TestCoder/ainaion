/** @central The one pink tree that opens no portal but teaches whoever comes near to open them. Where it stands is a single datum, `RevealingTree`, handed over by whoever builds the hall around it. Its own frame bends with the planet at the height of its floor: x and z run along the floor from the trunk and y is height above it. A tree without a hall is simply not there. */
import { anyPerpendicular, cross, dot, length, normalize, type Vec3 } from '../math/vec3.ts';
import { SANCTUARY } from './sanctuary-plan.ts';
import { PLANET } from './terrain-params.ts';

export interface RevealingTree {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly free: number;
}

export const REVEALING_TREE = { crownReach: 9, tall: 14, trunkTall: 6 } as const;

export interface TreeFrame {
  readonly up: Vec3;
  readonly east: Vec3;
  readonly north: Vec3;
  readonly floor: number;
}

export function frameOfTree({ at, up }: RevealingTree): TreeFrame {
  const east = anyPerpendicular(up);
  return { up, east, north: cross(up, east), floor: length(at) };
}

export function onTreeFloor({ up, east, north, floor }: TreeFrame, world: Vec3): Vec3 {
  const spread = floor / dot(world, up);
  return [dot(world, east) * spread, length(world) - floor, dot(world, north) * spread];
}

export function metresFromTree({ at, up }: RevealingTree, position: Vec3): number {
  const floor = length(at);
  const along = Math.acos(Math.min(1, Math.max(-1, dot(up, normalize(position))))) * floor;
  const above = length(position) - floor;
  return Math.sqrt(along * along + above * above);
}

export function trunkTopOf(tree: RevealingTree, direction: Vec3): number {
  const floor = length(tree.at);
  const isInTrunk = dot(tree.up, direction) > Math.cos(SANCTUARY.trunkRadius / floor);
  return isInTrunk ? floor + REVEALING_TREE.trunkTall : -Infinity;
}

export function isTreeBelowHorizon({ at, up }: RevealingTree, eye: Vec3): boolean {
  const [eyeRadius, crown] = [Math.max(length(eye), PLANET.radius), length(at) + REVEALING_TREE.tall];
  const seenOver = Math.acos(PLANET.radius / eyeRadius) + Math.acos(PLANET.radius / Math.max(crown, PLANET.radius));
  return Math.acos(Math.min(1, Math.max(-1, dot(up, normalize(eye))))) > seenOver + REVEALING_TREE.crownReach / PLANET.radius;
}
