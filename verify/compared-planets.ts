import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import type { PlanetRecipe } from '../src/engine/world/planet-recipe.ts';
import { STRANGE } from '../tests/support/strange-planet.ts';

export type Compared = 'first' | 'strange';
export const COMPARED: Readonly<Record<Compared, PlanetRecipe>> = { first: FIRST_PLANET, strange: STRANGE };
