/** @central How the caves are played: how far the camera may stand off under the rock and in the white rooms, and the places the menu leads to, the first cave, the dome with the story of the world, the first white hall and the last cave, where the little giant waits under the medusas. The book floats at the end of the farthest hall. Whoever asks for a place that is not laid yet waits before the rift. */
import { add, scale, type Vec3 } from '../../engine/math/index.ts';
import type { Caverns } from '../../engine/physics/index.ts';
import { type CaveShape, type CaveSpace, chamberNamed, type Spot, wayPoints } from '../../engine/world/index.ts';

export const CAVE_PLAY = { zoom: 1, before: { pass: 12, gallery: 15, little: 9, dome: 0.55 }, lookUp: 0.04 } as const;

export interface Standpoint {
  readonly at: Vec3;
  readonly facing: Vec3;
}

export interface CavePlay {
  readonly way: readonly Spot[];
  readonly zoom: (position: Vec3, asked: number) => number;
  readonly firstCave: (space: CaveSpace) => Standpoint | undefined;
  readonly galleryDoor: (space: CaveSpace) => Standpoint | undefined;
  readonly storyDome: (space: CaveSpace) => Standpoint | undefined;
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
    storyDome: (space) => {
      const { at: [x, , z], along: [across, inward], radius } = plan.places.find(({ chamber }) => chamber === chamberNamed('painted'))!;
      const back = CAVE_PLAY.before.dome * radius;
      const at = caverns.placeAt([x - across * back, z - inward * back]);
      return at && { at, facing: add(scale(space.across, across), scale(space.inward, inward)) };
    },
    littleOnesPlace: (space) => {
      const [x, , z] = plan.places.at(-1)!.at;
      const at = caverns.placeAt([x, z]);
      return at && { at, facing: scale(space.inward, -1) };
    },
  };
}
