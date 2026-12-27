/** @central The ground as the first planet has it, for whoever knows only its seed: the height its recipe gives (planets/first-planet.ts), on the CPU and the GPU. Whoever holds a planet asks the planet itself, so the same code serves any recipe. */
import { heightOf, heightWgsl } from './planet-recipe.ts';
import { FIRST_PLANET, firstPlan } from './planets/first-planet.ts';

export const surfaceHeight = heightOf(FIRST_PLANET);

export const groundWgsl = (seed: number): string => heightWgsl(firstPlan(seed));
