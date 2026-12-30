/** @central How the page knows the planets one can walk on. Their names stand in engine/world/space, beside the frames they carry. */
import { PLANET_NAMES, type PlanetName } from '../engine/world/index.ts';

export { PLANET_NAMES, type PlanetName };

export const isPlanetName = (name: string | undefined): name is PlanetName => PLANET_NAMES.some((planet) => planet === name);
