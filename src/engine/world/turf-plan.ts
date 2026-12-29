/** @central The meadow of a planet where it grows on ground that is not its open land. `turfOf` keeps every green of the meadow but not the bare grounds that a planet lays where it opens, nor the groves that thin its grass, since that ground is another's to shape. `turfUnderground` is the same meadow on a ball of any radius with no land above it, so none of the marks of the land outside reach down to it. */
import type { PlanetPlan, PlanetRecipe } from './planet-recipe.ts';

const without = (recipe: PlanetRecipe, part: 'tallGroves' | 'clearings'): PlanetRecipe => Object.fromEntries(Object.entries(recipe).filter(([name]) => name !== part)) as unknown as PlanetRecipe;

export function turfOf({ recipe, seed }: PlanetPlan): PlanetPlan {
  return { recipe: { ...without(recipe, 'tallGroves'), grounds: (recipe.grounds ?? []).filter(({ isBare }) => !isBare) }, seed };
}

export function turfUnderground(plan: PlanetPlan, radius: number): PlanetPlan {
  const { recipe, seed } = turfOf(plan);
  return { recipe: { ...without(recipe, 'clearings'), shape: { ...recipe.shape, radius }, grounds: [] }, seed };
}
