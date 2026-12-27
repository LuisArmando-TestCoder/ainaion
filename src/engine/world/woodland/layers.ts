/** @central The pairs that share out the storybook woods, from the widest layer to the narrowest: dark conifers against broad autumn crowns, the old trees against young amber ones, warm shrubs against green ones, ferns against broad leaves, and cool spikes of flowers against warm open ones. A recipe takes them as its `layers`. */
import type { VegetationLayers } from '../vegetation-layers.ts';

export const STORYBOOK_LAYERS = {
  groves: { metres: 140, cut: 0.02, full: 0.32, thinnest: 0.12, salt: 610, over: ['conifer'], under: ['autumn', 'golden'] },
  canopy: { metres: 96, cut: -0.12, full: 0.3, thinnest: 0.2, salt: 611, over: ['oldTree'], under: ['amber'] },
  shrubs: { metres: 44, cut: 0, full: 0.4, thinnest: 0.05, salt: 612, over: ['red', 'pink'], under: ['green', 'bush'] },
  floor: { metres: 24, cut: -0.08, full: 0.5, thinnest: 0.05, salt: 613, over: ['fern', 'shadeFern'], under: ['broadleaf'] },
  blossom: { metres: 16, cut: 0, full: 0.5, thinnest: 0.04, salt: 614, over: ['lupin', 'rosy'], under: ['redbell', 'susan', 'trillium'] },
} as const satisfies VegetationLayers;
