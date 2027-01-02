/** @central How the page knows the planets one can walk on. Their names stand in src/game/space.ts. */
import { PLANET_NAMES, type PlanetName } from '../game/space.ts';

export { PLANET_NAMES, type PlanetName };

export const isPlanetName = (name: string | undefined): name is PlanetName => PLANET_NAMES.some((planet) => planet === name);
