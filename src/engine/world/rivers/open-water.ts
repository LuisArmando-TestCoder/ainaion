/** @central The rivers of a whole planet as whatever stands or floats in them meets them: how far from the middle of the planet the water lies and how fast it runs. A net counts its levels from the radius of its own planet, so nobody else should turn a level into a place. */
import { scale, type Vec3 } from '../../math/vec3.ts';
import type { PlanetPlan } from '../planet-recipe.ts';

export interface OpenWater {
  readonly radius: number;
  readonly runs: Vec3;
}

export const openWaterOf = ({ recipe: { rivers, shape }, seed }: Pick<PlanetPlan, 'recipe' | 'seed'>) => (up: Vec3): OpenWater | undefined => {
  const reach = rivers?.riverAt(up, seed);
  return reach && reach.toBank < 0 ? { radius: shape.radius + reach.level, runs: scale(reach.toward, reach.speed) } : undefined;
};
