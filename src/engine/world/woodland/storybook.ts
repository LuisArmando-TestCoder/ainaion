/** @central The storybook woods, gathered. A planet's recipe takes `STORYBOOK_BIOMES`, or any of them, as its `biomes`; frontier.ts then joins them to whatever they border. */
import type { BiomeRules } from '../placement-rules.ts';
import { CROWN_RULES } from './autumn-crown.ts';
import { COAST_RULES, FLORA, FOREST_KINDS, MEADOW_RULES, RIVERSIDE, VALLEY_RULES } from './biomes.ts';
import { rulesOf } from './sowing.ts';
import { THICKET_RULES } from './thicket.ts';

const withFlora = ({ borders, elements }: BiomeRules): BiomeRules => ({ borders, elements: { ...FLORA, ...elements } });

export const STORYBOOK_BIOMES = {
  'storybook forest': rulesOf(FOREST_KINDS),
  'autumn crown': CROWN_RULES,
  'golden valley': withFlora({ ...VALLEY_RULES, elements: { ...VALLEY_RULES.elements, ...RIVERSIDE } }),
  'misty coast': withFlora(COAST_RULES),
  'flower meadow': withFlora(MEADOW_RULES),
  'flowering thicket': THICKET_RULES,
} as const satisfies Readonly<Record<string, BiomeRules>>;
