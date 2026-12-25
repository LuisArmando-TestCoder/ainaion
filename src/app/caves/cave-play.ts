/** @central How the caves are played: how far the camera may stand off under the rock and in the white rooms, and the places the menu leads to, the mouth on the land, the first white hall and the farthest hall, where the little giant waits before the far wall. Whoever asks for the white hall before the caves are laid waits at the mouth. */
import { normalize, scale, type Vec3 } from '../../engine/math/index.ts';
import type { Caverns } from '../../engine/physics/index.ts';
import { type CaveShape, type CaveSpace, FAR_HALL, type Spot, wayPoints } from '../../engine/world/index.ts';

export const CAVE_PLAY = { zoom: 1, before: { mouth: 17, gallery: 15, little: 22 }, littleFromWall: 6, lookUp: 0.04 } as const;

export type CavePlace = 'cave' | 'gallery';

export interface Arrival {
  readonly at: Vec3;
  readonly facing: Vec3;
}

export interface CavePlay {
  readonly way: readonly Spot[];
  readonly zoom: (position: Vec3, asked: number) => number;
  readonly wayTo: (place: CavePlace, space: CaveSpace) => Arrival;
  readonly littleOnesPlace: (space: CaveSpace) => Arrival | undefined;
}

export function createCavePlay({ plan }: CaveShape, caverns: Caverns): CavePlay {
  return {
    way: wayPoints(plan),
    zoom: (position, asked) => (caverns.holds(position) ? Math.min(asked, CAVE_PLAY.zoom) : asked),
    wayTo: (place, space) => {
      const inHalls = place === 'gallery' ? caverns.placeAt([plan.gallery[0], plan.gallery[2] - CAVE_PLAY.before.gallery]) : undefined;
      return { at: inHalls ?? normalize(space.mouthWorldOf([0, 0, -CAVE_PLAY.before.mouth])), facing: space.inward };
    },
    littleOnesPlace: (space) => {
      const at = caverns.placeAt([plan.gallery[0], plan.gallery[2] + FAR_HALL.to - CAVE_PLAY.littleFromWall]);
      return at && { at, facing: scale(space.inward, -1) };
    },
  };
}
