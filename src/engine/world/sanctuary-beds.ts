/** @central How much ground the foot of each plant takes in the beds of a sanctuary. Grass and flowers grow through one another; a bush or a fern shares its foot with nothing. */
import type { BiomeRules, ElementRule } from './placement-rules.ts';

export type BedPlant = 'grass' | 'flowers' | 'fern' | 'bush';

const footed = (stem: number, touches: readonly BedPlant[] = []): ElementRule => ({ room: { stem, spread: stem, from: 0, to: 1 }, touches, suits: [] });

export const SANCTUARY_BEDS: BiomeRules = {
  borders: [],
  elements: { bush: footed(0.15), fern: footed(0.1), flowers: footed(0.04, ['grass', 'flowers']), grass: footed(0.03, ['grass']) },
};
