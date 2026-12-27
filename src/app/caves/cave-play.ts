/** @central How the caves are played: how far the camera may stand off under the rock and in the white rooms, and the places the menu leads to, the first cave, the first white hall and the farthest hall, where the little giant waits before the far wall. Whoever asks for a place that is not laid yet waits before the rift. */
import { add, scale, type Vec3 } from '../../engine/math/index.ts';
import type { Caverns } from '../../engine/physics/index.ts';
import { type CaveShape, type CaveSpace, FAR_HALL, type Spot, wayPoints } from '../../engine/world/index.ts';

export const CAVE_PLAY = { zoom: 1, before: { pass: 12, gallery: 15, little: 22 }, littleFromWall: 6, lookUp: 0.04 } as const;

export interface Standpoint {
  readonly at: Vec3;
  readonly facing: Vec3;
}

export interface CavePlay {
  readonly way: readonly Spot[];
  readonly zoom: (position: Vec3, asked: number) => number;
  readonly firstCave: (space: CaveSpace) => Standpoint | undefined;
  readonly galleryDoor: (space: CaveSpace) => Standpoint | undefined;
  readonly littleOnesPlace: (space: CaveSpace) => Standpoint | undefined;
}

export function createCavePlay({ plan }: CaveShape, caverns: Caverns): CavePlay {
  return {
    way: wayPoints(plan),
    zoom: (position, asked) => (caverns.holds(position) ? Math.min(asked, CAVE_PLAY.zoom) : asked),
    firstCave: (space) => {
      const { walk: [[x, , z]], along: [across, inward] } = plan.places[0];
      const at = caverns.placeAt([x, z]);
      return at && { at, facing: add(scale(space.across, across), scale(space.inward, inward)) };
    },
    galleryDoor: (space) => {
      const at = caverns.placeAt([plan.gallery[0], plan.gallery[2] - CAVE_PLAY.before.gallery]);
      return at && { at, facing: space.inward };
    },
    littleOnesPlace: (space) => {
      const at = caverns.placeAt([plan.gallery[0], plan.gallery[2] + FAR_HALL.to - CAVE_PLAY.littleFromWall]);
      return at && { at, facing: scale(space.inward, -1) };
    },
  };
}
