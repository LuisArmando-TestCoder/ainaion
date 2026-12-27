import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import type { PlanetRecipe } from '../src/engine/world/planet-recipe.ts';
import { volunaAt } from '../src/engine/world/planets/voluna.ts';
import { RIFT_FRAME } from '../src/engine/world/roots/salar.ts';
import { LARGE } from '../tests/support/large-planet.ts';
import { STRANGE } from '../tests/support/strange-planet.ts';

export type Compared = 'first' | 'strange' | 'large' | 'voluna';
export const COMPARED: Readonly<Record<Compared, PlanetRecipe>> = { first: FIRST_PLANET, strange: STRANGE, large: LARGE, voluna: volunaAt(RIFT_FRAME) };
