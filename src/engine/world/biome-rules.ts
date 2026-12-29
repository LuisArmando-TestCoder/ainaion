/** @central The placement rules of every biome in the worlds, in one table: what may stand in it, how much room each thing takes and what it may touch. Whatever sows a biome takes its distances from here. tests/biome-rules.test.ts holds what is really sown to them. */
import { CAVE_BED, CAVE_WALLS_AND_ROOFS } from './cave/cave-life.ts';
import { MEADOW_WOOD } from './forest.ts';
import { GARDEN_GROUND } from './garden-objects.ts';
import { HANGING_WOOD } from './hanging-wood.ts';
import type { BiomeRules } from './placement-rules.ts';
import { VOLUNA_BIOMES } from './planets/voluna.ts';
import { STONE_FIELDS } from './rocks.ts';
import { LIGHT_GARDEN } from './roots/light-tree.ts';
import { RIFT_FLOOR } from './roots/rift-floor.ts';
import { PILLAR_SAND } from './sand-landmarks.ts';
import { SANCTUARY_BEDS } from './sanctuary-beds.ts';
import { SNOW_THICKET } from './snow-flora.ts';
import { TEMPLE_FLOOR } from './temple-flowers.ts';
import { TOWN_GREEN } from './towns.ts';
import { STORYBOOK_BIOMES } from './woodland/storybook.ts';

export const BIOME_RULES: Readonly<Record<string, BiomeRules>> = {
  ...VOLUNA_BIOMES,
  ...STORYBOOK_BIOMES,
  'meadow wood': MEADOW_WOOD,
  'stone fields': STONE_FIELDS,
  'light garden': LIGHT_GARDEN,
  gardens: GARDEN_GROUND,
  'hanging wood': HANGING_WOOD,
  'pillar sand': PILLAR_SAND,
  'town green': TOWN_GREEN,
  'temple floor': TEMPLE_FLOOR,
  'cave floor': CAVE_BED,
  'cave walls and roofs': CAVE_WALLS_AND_ROOFS,
  sanctuaries: SANCTUARY_BEDS,
  'snow thicket': SNOW_THICKET,
  'rift floor': RIFT_FLOOR,
};
