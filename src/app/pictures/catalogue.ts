/** @central Which picture stands for which entry of the menu. An entry carries its group and name in the page, such as data-place="snow", and scripts/lines/pictures.ts holds a picture under the same group and name; an entry without a picture stops the page from starting, so the lint rule pictured-entries refuses it. */
import type { PictureGroups } from './live-pictures.ts';
import type { PlanetName } from '../planets.ts';
import type { Way } from '../ways.ts';
import type { LineModel } from './line-models.ts';

const WAY_PICTURES = { last: 'key portal', grass: 'place grass', garden: 'place garden', wood: 'place wood', sand: 'place sand', snow: 'place snow', canyon: 'place canyon', mountain: 'place mountain', temple: 'place temple', sierra: 'place sierra', water: 'place boat', tree: 'place tree', ruins: 'place ruins', pillars: 'place pillars', jungle: 'place jungle', 'giant-forest': 'place giant-forest', prairie: 'place prairie', salt: 'place salt', cave: 'place cave', roots: 'place roots', chalet: 'place chalet', airship: 'place airship', 'golden-valley': 'place golden-valley', 'autumn-crown': 'place autumn-crown', 'misty-coast': 'place misty-coast', thicket: 'place thicket', peak: 'place peak', fortress: 'place fortress', 'stone-bridge': 'place stone-bridge', 'arched-bridge': 'place arched-bridge', 'railed-bridge': 'place railed-bridge', 'plank-bridge': 'place plank-bridge', waterfall: 'place waterfall', spring: 'place spring', river: 'place river', estuary: 'place estuary' } as const satisfies Record<Way, string>;
const PLANET_PICTURES = { terra: 'place wood', voluna: 'place jungle' } as const satisfies Record<PlanetName, string>;
const SLIDE_PICTURES = { ainaion: 'picture world', places: 'place path', nature: 'place waterfall', bridges: 'place stone-bridge', caves: 'place great-cave', palace: 'place airship', built: 'place garden', living: 'place monster', time: 'hour dusk', world: 'cheat wind', speed: 'picture speedometer', keys: 'key jump' } as const;

export function menuPictures(models: ReadonlyMap<string, LineModel>): PictureGroups {
  const groups: Record<string, Record<string, LineModel>> = {};
  for (const [key, model] of models) {
    const [group, name] = key.split(' ') as [string, string];
    (groups[group] ??= {})[name] = model;
  }
  const borrow = (group: string, pictures: Readonly<Record<string, string>>): void => {
    for (const [name, key] of Object.entries(pictures)) {
      const model = models.get(key);
      if (!model) throw new Error(`The ${group} "${name}" has no picture.`);
      (groups[group] ??= {})[name] = model;
    }
  };
  borrow('slide', SLIDE_PICTURES);
  borrow('way', WAY_PICTURES);
  borrow('world', PLANET_PICTURES);
  return groups;
}
