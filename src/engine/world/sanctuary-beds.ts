/** @central How much ground the foot of each plant takes in the beds of a sanctuary. Flowers grow through one another; a bush or a fern shares its foot with nothing but the grass, which is laid in sods (mesh/sanctuary/lawn.ts). */
import type { BiomeRules, ElementRule } from './placement-rules.ts';

export type BedPlant = 'flowers' | 'fern' | 'bush';

const footed = (stem: number, touches: readonly BedPlant[] = []): ElementRule => ({ room: { stem, spread: stem, from: 0, to: 1 }, touches, suits: [] });

export const SANCTUARY_BEDS: BiomeRules = {
  borders: [],
  elements: { bush: footed(0.15), fern: footed(0.1), flowers: footed(0.04, ['flowers']) },
};
