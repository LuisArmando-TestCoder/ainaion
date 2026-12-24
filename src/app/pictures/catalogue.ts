/** @central Which picture stands for which entry of the menu. An entry carries its group and name in the page, such as data-place="snow", and scripts/lines/pictures.ts holds a picture under the same group and name; an entry without a picture stops the menu from being built and does not pass the tests. */
import type { PictureGroups } from './live-pictures.ts';
import type { LineModel } from './line-models.ts';

const SLIDE_PICTURES = { ainaion: 'picture world', land: 'place wood', built: 'place garden', living: 'place monster', time: 'hour dusk', world: 'cheat wind', speed: 'picture speedometer', keys: 'key jump' } as const;

export function menuPictures(models: ReadonlyMap<string, LineModel>): PictureGroups {
  const groups: Record<string, Record<string, LineModel>> = { slide: {} };
  for (const [key, model] of models) {
    const [group, name] = key.split(' ') as [string, string];
    (groups[group] ??= {})[name] = model;
  }
  for (const [slide, key] of Object.entries(SLIDE_PICTURES)) {
    const model = models.get(key);
    if (!model) throw new Error(`The slide "${slide}" has no picture.`);
    groups.slide![slide] = model;
  }
  return groups;
}
