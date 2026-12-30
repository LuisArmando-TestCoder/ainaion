/** @central What a planet weighs, and what Saturn weighs. A planet weighs what makes it pull at its ground, or at its sea where that is higher, as its recipe says, and Saturn weighs what holds Terra on its orbit. Where every body stands and how they pull together is the map of space, space/star-map.ts. */
import { circledIn, type Mass, massPulling } from '../gravity/pull.ts';
import { scale, type Vec3 } from '../math/vec3.ts';
import type { PlanetRecipe } from './planet-recipe.ts';
import { ORBIT_METRES, SATURN, TO_SATURN } from './saturn.ts';
import { DAY_SECONDS } from './sky.ts';

const CENTRE: Vec3 = [0, 0, 0];

export const planetMass = ({ shape, terrain, mechanics }: Pick<PlanetRecipe, 'shape' | 'terrain' | 'mechanics'>): Mass => massPulling(CENTRE, shape.radius + Math.max(0, terrain.seaLevel), mechanics.gravity);

export const SATURN_MASS = circledIn(scale(TO_SATURN, ORBIT_METRES), SATURN.equatorKilometres * SATURN.metresPerKilometre, ORBIT_METRES, DAY_SECONDS);
