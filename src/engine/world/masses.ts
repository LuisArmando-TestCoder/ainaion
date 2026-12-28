/** @central The masses of the universe. A planet weighs what makes it pull at its ground, or at its sea where that is higher, as its recipe says, the moon is as dense as the planet it circles, and Saturn weighs what holds that planet on its orbit. `pullInSpace` is the pull on anything that flies there: the planet and the moon close by, and of Saturn only what is left for whoever falls around it together with the planet. A new body needs one more `Mass` in `massesAround`. */
import { asDenseAs, circledIn, type Mass, massPulling, pullInFreeFall } from '../gravity/pull.ts';
import { scale, type Vec3 } from '../math/vec3.ts';
import type { PlanetRecipe } from './planet-recipe.ts';
import { ORBIT_METRES, SATURN, TO_SATURN } from './saturn.ts';
import { DAY_SECONDS, MOON, moonPosition } from './sky.ts';

const CENTRE: Vec3 = [0, 0, 0];

export const planetMass = ({ shape, terrain, mechanics }: Pick<PlanetRecipe, 'shape' | 'terrain' | 'mechanics'>): Mass => massPulling(CENTRE, shape.radius + Math.max(0, terrain.seaLevel), mechanics.gravity);

export const SATURN_MASS = circledIn(scale(TO_SATURN, ORBIT_METRES), SATURN.equatorKilometres * SATURN.metresPerKilometre, ORBIT_METRES, DAY_SECONDS);

export const massesAround = (planet: Mass, seconds: number): readonly Mass[] => [asDenseAs(planet, moonPosition(seconds), MOON.radius), SATURN_MASS];

export const pullInSpace = (planet: Mass, at: Vec3, seconds: number): Vec3 => pullInFreeFall(planet, massesAround(planet, seconds), at);
