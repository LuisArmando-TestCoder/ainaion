/** @central Where the land of stone roots is. It hangs in a space of its own, straight above the rift and far past the caves, bent to a wide ball so that a lawn is level wherever one stands. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { Portal, PortalPair } from '../portal.ts';
import { CAVE_MOUTH } from '../cave/cave-mouth.ts';
import { mouthOn } from '../wormhole.ts';
import { RIFT } from './rift.ts';
import { ROOT_STONE } from './root-shape.ts';
import type { Spot } from './root-plan.ts';

export const ROOT_SPACE = { radius: 4600, room: 190, sky: 26000 } as const;

export interface RiftSite {
  readonly foot: Vec3;
  readonly inward: Vec3;
}

export interface RootSpace {
  readonly up: Vec3;
  readonly across: Vec3;
  readonly inward: Vec3;
  readonly riftFoot: Vec3;
  readonly pair: PortalPair;
  readonly holds: (world: Vec3) => boolean;
  readonly worldOf: (at: Spot) => Vec3;
  readonly localOf: (world: Vec3) => Spot;
  readonly riftLocalOf: (world: Vec3) => Spot;
  readonly riftWorldOf: (at: Spot) => Vec3;
  readonly passInto: (beyond: Portal, pass: Spot) => PortalPair;
}

export function rootSpace({ foot, inward: toward }: RiftSite): RootSpace {
  const up = normalize(foot);
  const inward = normalize(tangentPart(toward, up));
  const across = cross(up, inward);
  const { radius, room } = ROOT_SPACE;
  const worldOf = ([x, y, z]: Spot): Vec3 => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
  const localOf = (world: Vec3): Spot => {
    const spread = radius / dot(world, up);
    return [dot(world, across) * spread, length(world) - radius, dot(world, inward) * spread];
  };
  const riftWorldOf = ([x, y, z]: Spot): Vec3 => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z))));
  const { onLand, inRoots } = RIFT.ball;
  const near = { ...mouthOn(riftWorldOf([0, 0, onLand]), riftWorldOf([0, 0, onLand - 1])), isBacked: true };
  const far = { ...mouthOn(worldOf([0, 0, inRoots]), worldOf([0, 0, inRoots + 1])), isBacked: true };
  const { min, max } = ROOT_STONE.bounds;
  return {
    up,
    across,
    inward,
    riftFoot: foot,
    pair: { near, far },
    localOf,
    worldOf,
    riftLocalOf: (world) => {
      const apart = sub(world, foot);
      return [dot(apart, across), dot(apart, up), dot(apart, inward)];
    },
    riftWorldOf,
    passInto: (beyond, pass) => {
      const foothold = worldOf(pass);
      const upThere = normalize(foothold);
      const normal = normalize(tangentPart(scale(inward, -1), upThere));
      const { width, height } = CAVE_MOUTH.arch;
      return { near: { origin: add(foothold, scale(upThere, height / 2 - 0.9)), right: cross(upThere, normal), up: upThere, normal, width, height, isPlain: true }, far: beyond };
    },
    holds: (world) => dot(world, up) > radius / 2 && localOf(world).every((metres, axis) => metres > min[axis]! - room && metres < max[axis]! + room),
  };
}
