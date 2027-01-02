/** @central How near anybody is to a point: the person, and the eye of the camera wherever it hovers. Collision is exact within `exactWithin` metres of them and beyond them it is the shape as it is drawn from so far, so what is felt and what is seen lose their detail together, and nothing changes under a hand. Where nobody has said where they are, everything is exact. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';
import { pixelFrom } from '../geometry/index.ts';

export const ATTENTION = { exactWithin: 3 } as const;

export interface Attention {
  readonly attend: (places: readonly Vec3[]) => void;
  readonly fineAt: (at: Vec3) => number;
}

export function createAttention(): Attention {
  let attended: readonly Vec3[] = [];
  return {
    attend: (places) => {
      attended = places;
    },
    fineAt: (at) => {
      if (attended.length === 0) return 0;
      const metres = attended.reduce((least, place) => Math.min(least, distanceBetween(at, place)), Infinity);
      return pixelFrom(Math.max(0, metres - ATTENTION.exactWithin));
    },
  };
}
