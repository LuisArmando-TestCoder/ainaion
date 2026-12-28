/** @central The pairs that share out the storybook woods, from the widest layer to the narrowest: dark conifers against broad autumn crowns, crimson oaks against amber ones, the old trees against young amber ones, warm shrubs against green ones, ferns against broad leaves, and cool spikes of flowers against warm open ones. Three more share out the thickets: weeping bottlebrush against feathery threadleaf, fruiting dewdrop against bougainvillea, and crotons against jade, so every thicket mixes several kinds and no two mix the same. A recipe takes them as its `layers`. */
import type { VegetationLayers } from '../vegetation-layers.ts';

export const STORYBOOK_LAYERS = {
  groves: { metres: 140, cut: 0.02, full: 0.32, thinnest: 0.6, salt: 610, over: ['conifer'], under: ['autumn', 'golden'] },
  crowns: { metres: 62, cut: 0.03, full: 0.2, thinnest: 0.75, salt: 618, over: ['crimsonOak'], under: ['amberOak'] },
  canopy: { metres: 96, cut: -0.3, full: 0.3, thinnest: 0.65, salt: 611, over: ['oldTree'], under: ['amber'] },
  shrubs: { metres: 44, cut: 0, full: 0.4, thinnest: 0.5, salt: 612, over: ['red', 'pink'], under: ['green', 'bush'] },
  floor: { metres: 24, cut: -0.08, full: 0.5, thinnest: 0.5, salt: 613, over: ['fern', 'shadeFern'], under: ['broadleaf'] },
  screens: { metres: 31, cut: 0, full: 0.12, thinnest: 0.35, salt: 615, over: ['bottlebrush'], under: ['threadleaf'] },
  arches: { metres: 21, cut: 0, full: 0.12, thinnest: 0.35, salt: 616, over: ['dewdrop'], under: ['bougainvillea'] },
  feet: { metres: 13, cut: -0.05, full: 0.15, thinnest: 0.3, salt: 617, over: ['croton'], under: ['jade'] },
  blossom: { metres: 16, cut: 0, full: 0.5, thinnest: 0.5, salt: 614, over: ['lupin', 'rosy'], under: ['redbell', 'susan', 'trillium'] },
} as const satisfies VegetationLayers;
