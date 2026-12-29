/** @central The placement rules of every biome in the worlds, in one table: what may stand in it, how much room each thing takes and what it may touch. Whatever sows a biome takes its distances from here. RULES_STILL_OWED names the places whose things still stand by a lattice or a list of their own; tests/biome-rules.test.ts lets that list only shrink. */
import { MEADOW_WOOD } from './forest.ts';
import type { BiomeRules } from './placement-rules.ts';
import { VOLUNA_BIOMES } from './planets/voluna.ts';
import { STONE_FIELDS } from './rocks.ts';
import { LIGHT_GARDEN } from './roots/light-tree.ts';
import { STORYBOOK_BIOMES } from './woodland/storybook.ts';

export const BIOME_RULES: Readonly<Record<string, BiomeRules>> = {
  ...VOLUNA_BIOMES,
  ...STORYBOOK_BIOMES,
  'meadow wood': MEADOW_WOOD,
  'stone fields': STONE_FIELDS,
  'light garden': LIGHT_GARDEN,
};

export const RULES_STILL_OWED = ['open snow', 'open sand', 'gardens', 'sanctuaries', 'hanging woods', 'blue caves', 'temple floors', 'towns'] as const;
