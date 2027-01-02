/** @central The one answer to "can this be seen?". A ball counts as seen while any part of it may show anywhere in a picture, never only while the middle of the picture or a single line of sight meets it. `inPicture` asks the four sides of one lens, `seenBy` also lets the planet hide what lies past its horizon, and `seenByAny` asks every lens that is looking: the camera, the ones beyond portals and the one under the water. Whoever sorts long lists asks for `planesSeen` and looks through them on a shelf (math/ball-shelf.ts). A lens under water is only looked at through that water, so it says which part of its picture `shows`, and all of these heed it: hand over the whole lens and never only its matrix. */
import { aheadPlane, type Plane, type ScreenPart, sidePlanes, sphereTouches } from '../math/frustum.ts';
import type { Vec3 } from '../math/vec3.ts';
import { isOverHorizon } from './over-horizon.ts';

export type SeesBall = (middle: Vec3, reach: number) => boolean;

export interface Picture {
  readonly viewProjection: ArrayLike<number>;
  readonly mirror?: { readonly shows?: ScreenPart | undefined } | undefined;
}

export interface ViewingLens extends Picture {
  readonly camera: Vec3;
}

export const sidesSeen = ({ viewProjection, mirror }: Picture, part?: ScreenPart): Plane[] => sidePlanes(viewProjection, part ?? mirror?.shows);

export const planesSeen = (picture: Picture, part?: ScreenPart): Plane[] => [...sidesSeen(picture, part), aheadPlane(picture.viewProjection)];

export function inPicture(picture: Picture, part?: ScreenPart): SeesBall {
  const planes = planesSeen(picture, part);
  return (middle, reach) => sphereTouches(planes, middle, reach);
}

export function seenBy(lens: ViewingLens, part?: ScreenPart): SeesBall {
  const isInPicture = inPicture(lens, part);
  return (middle, reach) => isInPicture(middle, reach) && isOverHorizon(lens.camera, middle, reach);
}

export function seenByAny(lenses: readonly ViewingLens[]): SeesBall {
  const each = lenses.map((lens) => seenBy(lens));
  return (middle, reach) => each.some((sees) => sees(middle, reach));
}
