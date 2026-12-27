/** @central The planets one can walk on, by the names the page and the ways of portals use for them. */
export const PLANET_NAMES = ['terra', 'voluna'] as const;
export type PlanetName = (typeof PLANET_NAMES)[number];

export const isPlanetName = (name: string | undefined): name is PlanetName => PLANET_NAMES.some((planet) => planet === name);
