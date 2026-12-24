/** @central Where the caves are. They hang in a space of their own, straight above their mouth and far past everything else, bent to a wide ball so that a floor is level wherever one stands. The way in is a plain step upward that nobody can see, because both sides of it are the same rock. */
import { add, cross, dot, length, normalize, scale, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { Portal, PortalPair } from '../portal.ts';
import { CAVE_MOUTH } from './cave-mouth.ts';
import type { CaveBounds } from './cave-shape.ts';
import type { Spot } from './cave-plan.ts';

export const CAVE_SPACE = { radius: 3200, room: 170 } as const;

export interface CaveMouthSite {
  readonly foot: Vec3;
  readonly inward: Vec3;
}

export interface CaveSpace {
  readonly up: Vec3;
  readonly across: Vec3;
  readonly inward: Vec3;
  readonly mouthFoot: Vec3;
  readonly pair: PortalPair;
  readonly holds: (world: Vec3) => boolean;
  readonly worldOf: (at: Spot) => Vec3;
  readonly localOf: (world: Vec3) => Spot;
  readonly mouthLocalOf: (world: Vec3) => Spot;
  readonly mouthWorldOf: (at: Spot) => Vec3;
}

export function caveSpace({ foot, inward: toward }: CaveMouthSite, bounds: CaveBounds): CaveSpace {
  const up = normalize(foot);
  const inward = normalize(tangentPart(toward, up));
  const across = cross(up, inward);
  const middle = CAVE_MOUTH.arch.height / 2 - 0.9;
  const { arch } = CAVE_MOUTH;
  const near: Portal = { origin: add(foot, scale(up, middle)), right: cross(up, scale(inward, -1)), up, normal: scale(inward, -1), ...arch, isPlain: true };
  const far: Portal = { origin: scale(up, CAVE_SPACE.radius + middle), right: cross(up, inward), up, normal: inward, ...arch, isPlain: true };
  const localOf = (world: Vec3): Spot => {
    const away = length(world);
    const spread = (CAVE_SPACE.radius * away) / dot(world, up) / away;
    return [dot(world, across) * spread, away - CAVE_SPACE.radius, dot(world, inward) * spread];
  };
  const { min, max } = bounds;
  const { room } = CAVE_SPACE;
  return {
    up,
    across,
    inward,
    mouthFoot: foot,
    pair: { near, far },
    localOf,
    worldOf: ([x, y, z]) => scale(normalize(add(scale(up, CAVE_SPACE.radius), add(scale(across, x), scale(inward, z)))), CAVE_SPACE.radius + y),
    mouthLocalOf: (world) => {
      const from = add(world, scale(foot, -1));
      return [dot(from, across), dot(from, up), dot(from, inward)];
    },
    mouthWorldOf: ([x, y, z]) => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z)))),
    holds: (world) => {
      if (dot(world, up) < CAVE_SPACE.radius / 2) return false;
      const [x, y, z] = localOf(world);
      return x > min[0] - room && x < max[0] + room && y > min[1] - room && y < max[1] + room && z > min[2] - room && z < max[2] + room;
    },
  };
}
