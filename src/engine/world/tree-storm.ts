/** @central The storm of the tree of light. Wind streams out of the tree along the ground in every direction, hardest at its heart and fading to nothing at `reach`. One share, 0 at the edge and 1 at the heart, drives the wind, the weight against the being, the debris, the light and the shaking, so they always grow together. */
import { distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export const TREE_STORM = {
  reach: 78,
  heart: 3,
  strongestWind: 27,
  windCurve: 0.85,
  lightCurve: 1.8,
  quake: 0.024,
  quakeCurve: 2.2,
} as const;

export interface Storm {
  readonly share: number;
  readonly outward: Vec3;
}

const eased = (value: number): number => value * value * (3 - 2 * value);

export function stormAt(base: Vec3, position: Vec3): Storm {
  const metres = distanceBetween(base, position);
  if (metres >= TREE_STORM.reach) return { share: 0, outward: [0, 0, 0] };
  const away = tangentPart(sub(position, base), normalize(position));
  const isAtHeart = dot(away, away) < 1e-6;
  return { share: eased(1 - metres / TREE_STORM.reach), outward: isAtHeart ? [0, 0, 0] : normalize(away) };
}

export function stormWindAt(base: Vec3, position: Vec3): Vec3 {
  const { share, outward } = stormAt(base, position);
  return scale(outward, TREE_STORM.strongestWind * share ** TREE_STORM.windCurve);
}

export const stormLight = (share: number): number => share ** TREE_STORM.lightCurve;
export const stormQuake = (share: number): number => TREE_STORM.quake * share ** TREE_STORM.quakeCurve;
export const isAtHeart = (base: Vec3, position: Vec3): boolean => distanceBetween(base, position) < TREE_STORM.heart;
