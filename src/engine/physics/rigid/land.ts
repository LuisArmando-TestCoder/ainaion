/** @central How the core asks for the land it stands on. A `Land` is no body and no mesh: it answers where a point that is about to move meets something solid, how far that is and which way the surface looks, and, where it knows, how it rubs against what lies on it. So a planet that is worked out from numbers, a cave and a floor of boards all serve alike. `isFar` is the cheap question asked first, so that a body high in the air costs next to nothing. */
import type { Vec3 } from '../../math/vec3.ts';

export interface Met {
  readonly gap: number;
  readonly normal: Vec3;
  readonly friction?: number;
}

export interface Land {
  readonly isFar: (middle: Vec3, moves: Vec3, reach: number) => boolean;
  readonly sees?: number | undefined;
  readonly meets: (middle: Vec3, point: Vec3, moves: Vec3, within: number) => Met | null;
}

export const NO_LAND: Land = { isFar: () => true, meets: () => null };
