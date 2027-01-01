/** @central Which little flowers grow on which ground, on every planet: those of the meadows on green grass, warm ones in the grass of the sand, cold and violet ones on the snow, deep bright ones on the rock of the tundra and the ranges, and pale, lantern-like ones among the stone roots of the rift and in the mouth of its caves. A bouquet only names kinds; how a flower grows, thins and glows is the same everywhere and stands in wildflowers.ts. SURFACE_KINDS holds the kinds of the open land one ground after another, `bouquetSpans` says where each ground has its own, and MEADOW_FIELD is how they are sown. */
import { WILD_GROUNDS, type WildGround } from './wild-turf.ts';
import { BLOOMS_AROUND, type FlowerField, REVEALED, type Wildflower, WILDFLOWER_FIELD, WILDFLOWER_STAGES, WILDFLOWERS } from './wildflowers.ts';

export type FlowerGround = 'meadow' | WildGround;

export const FLOWER_GROUNDS: readonly FlowerGround[] = ['meadow', ...WILD_GROUNDS];

export const BOUQUETS: Readonly<Record<FlowerGround | 'rift', readonly Wildflower[]>> = {
  meadow: WILDFLOWERS,
  sand: [
    { name: 'desert marigold', form: 'open', leaf: 'spoon', texture: 'silken', petals: 12, layers: 2, long: 0.03, wide: 0.014, widestAt: 0.7, cup: 0.25, heartShare: 0.3, stem: [0.34, 0.56], petal: '#f6c21a', tip: '#ffe267', heart: '#b8690e' },
    { name: 'blanket flower', form: 'open', leaf: 'lance', texture: 'ringed', petals: 10, layers: 2, long: 0.032, wide: 0.017, widestAt: 0.75, cup: 0.2, heartShare: 0.3, stem: [0.34, 0.58], petal: '#c8261c', tip: '#ffb52c', heart: '#5c1a14' },
    { name: 'sun cup', form: 'open', leaf: 'spoon', texture: 'veined', petals: 5, layers: 1, long: 0.034, wide: 0.036, widestAt: 0.72, cup: 0.55, heartShare: 0.18, stem: [0.3, 0.48], petal: '#fbf0d2', tip: '#fffdf4', heart: '#e8a81e' },
    { name: 'sand verbena', form: 'cluster', leaf: 'oval', texture: 'silken', petals: 18, layers: 1, long: 0.012, wide: 0.04, widestAt: 0.5, cup: 0.7, heartShare: 0, stem: [0.3, 0.5], petal: '#d8337e', tip: '#f47bb0', heart: '#fbe3ec' },
    { name: 'ember spike', form: 'spike', leaf: 'lance', texture: 'speckled', petals: 22, layers: 1, long: 0.023, wide: 0.02, widestAt: 0.55, cup: 0.5, heartShare: 0, stem: [0.46, 0.7], petal: '#e8481c', tip: '#ff9440', heart: '#8c1f12' },
    { name: 'desert bluebell', form: 'open', leaf: 'oval', texture: 'silken', petals: 5, layers: 1, long: 0.026, wide: 0.026, widestAt: 0.7, cup: 0.8, heartShare: 0.18, stem: [0.32, 0.5], petal: '#2b45c4', tip: '#5f7df2', heart: '#f4ecd0' },
  ],
  snow: [
    { name: 'snow crocus', form: 'open', leaf: 'strap', texture: 'veined', petals: 6, layers: 1, long: 0.04, wide: 0.026, widestAt: 0.6, cup: 0.95, heartShare: 0.18, stem: [0.28, 0.42], petal: '#7a3fc4', tip: '#b48cf0', heart: '#f29a1a' },
    { name: 'glacier star', form: 'open', leaf: 'strap', texture: 'silken', petals: 6, layers: 2, long: 0.03, wide: 0.02, widestAt: 0.62, cup: 0.35, heartShare: 0.22, stem: [0.3, 0.46], petal: '#2f6fe0', tip: '#7fb4ff', heart: '#f4f8ff' },
    { name: 'winter rose', form: 'open', leaf: 'cut', texture: 'speckled', petals: 5, layers: 2, long: 0.034, wide: 0.034, widestAt: 0.68, cup: 0.4, heartShare: 0.24, stem: [0.3, 0.46], petal: '#d65a96', tip: '#f6b6d2', heart: '#f0dc6a' },
    { name: 'frost phlox', form: 'cluster', leaf: 'lance', texture: 'silken', petals: 18, layers: 1, long: 0.012, wide: 0.04, widestAt: 0.5, cup: 0.6, heartShare: 0, stem: [0.28, 0.46], petal: '#8f6fe8', tip: '#c9b8ff', heart: '#fff4b8' },
    { name: 'winter aconite', form: 'open', leaf: 'cut', texture: 'silken', petals: 7, layers: 1, long: 0.026, wide: 0.02, widestAt: 0.65, cup: 0.7, heartShare: 0.3, stem: [0.26, 0.4], petal: '#f5cc1c', tip: '#ffe878', heart: '#c8920e' },
    { name: 'ice spike', form: 'spike', leaf: 'spoon', texture: 'speckled', petals: 22, layers: 1, long: 0.022, wide: 0.02, widestAt: 0.55, cup: 0.5, heartShare: 0, stem: [0.42, 0.62], petal: '#1f8fc0', tip: '#8fe0f4', heart: '#14507c' },
  ],
  rock: [
    { name: 'gentian', form: 'open', leaf: 'oval', texture: 'speckled', petals: 5, layers: 2, long: 0.03, wide: 0.026, widestAt: 0.62, cup: 0.6, heartShare: 0.18, stem: [0.28, 0.44], petal: '#1c37c8', tip: '#4a6cf4', heart: '#eef2ff' },
    { name: 'edelweiss', form: 'open', leaf: 'lance', texture: 'silken', petals: 9, layers: 2, long: 0.032, wide: 0.014, widestAt: 0.5, cup: 0.15, heartShare: 0.32, stem: [0.28, 0.46], petal: '#ece9da', tip: '#ffffff', heart: '#e2c45a' },
    { name: 'mountain poppy', form: 'open', leaf: 'cut', texture: 'veined', petals: 4, layers: 2, long: 0.034, wide: 0.044, widestAt: 0.74, cup: 0.6, heartShare: 0.2, stem: [0.34, 0.54], petal: '#f0641c', tip: '#ffa24a', heart: '#f6dc5a' },
    { name: 'moss campion', form: 'cluster', leaf: 'strap', texture: 'silken', petals: 20, layers: 1, long: 0.012, wide: 0.04, widestAt: 0.5, cup: 0.8, heartShare: 0, stem: [0.26, 0.42], petal: '#d8408c', tip: '#f58fbe', heart: '#fff0c8' },
    { name: 'alpine aster', form: 'open', leaf: 'spoon', texture: 'silken', petals: 13, layers: 1, long: 0.03, wide: 0.011, widestAt: 0.68, cup: 0.2, heartShare: 0.34, stem: [0.32, 0.5], petal: '#8a52cc', tip: '#bd92f0', heart: '#f2b81e' },
    { name: 'crimson lousewort', form: 'spike', leaf: 'cut', texture: 'speckled', petals: 22, layers: 1, long: 0.022, wide: 0.02, widestAt: 0.55, cup: 0.5, heartShare: 0, stem: [0.42, 0.64], petal: '#c42448', tip: '#f0708a', heart: '#6e1230' },
  ],
  rift: [
    { name: 'moon orchid', form: 'open', leaf: 'strap', texture: 'speckled', petals: 5, layers: 1, long: 0.044, wide: 0.036, widestAt: 0.66, cup: 0.35, heartShare: 0.2, stem: [0.42, 0.6], petal: '#ece2f6', tip: '#ffffff', heart: '#c03a8c' },
    { name: 'root lantern', form: 'open', leaf: 'oval', texture: 'veined', petals: 6, layers: 1, long: 0.036, wide: 0.024, widestAt: 0.6, cup: 0.95, heartShare: 0.2, stem: [0.4, 0.58], petal: '#f28a24', tip: '#ffd06a', heart: '#b0340e' },
    { name: 'mist violet', form: 'open', leaf: 'oval', texture: 'ringed', petals: 5, layers: 2, long: 0.03, wide: 0.028, widestAt: 0.7, cup: 0.3, heartShare: 0.18, stem: [0.36, 0.54], petal: '#7d4be0', tip: '#b99cff', heart: '#ffe68a' },
    { name: 'dew cluster', form: 'cluster', leaf: 'spoon', texture: 'silken', petals: 20, layers: 1, long: 0.013, wide: 0.044, widestAt: 0.5, cup: 0.7, heartShare: 0, stem: [0.38, 0.56], petal: '#3fb6d8', tip: '#b4f0ff', heart: '#fff6c4' },
    { name: 'blushing star', form: 'open', leaf: 'lance', texture: 'silken', petals: 8, layers: 2, long: 0.034, wide: 0.016, widestAt: 0.62, cup: 0.3, heartShare: 0.22, stem: [0.38, 0.56], petal: '#ee5f92', tip: '#ffc0d4', heart: '#ffd84e' },
    { name: 'foxglove', form: 'spike', leaf: 'oval', texture: 'speckled', petals: 24, layers: 1, long: 0.026, wide: 0.022, widestAt: 0.6, cup: 0.5, heartShare: 0, stem: [0.56, 0.78], petal: '#b23cae', tip: '#ec9ade', heart: '#5c1a66' },
  ],
};

export const SURFACE_KINDS: readonly Wildflower[] = FLOWER_GROUNDS.flatMap((ground) => BOUQUETS[ground]);

export const MEADOW_FIELD: FlowerField = { ...WILDFLOWER_FIELD, soil: 'open land', kinds: SURFACE_KINDS, keepsOff: 0, revealed: REVEALED, bloomsAround: BLOOMS_AROUND, tilts: 0.28, leavesWithin: WILDFLOWER_STAGES.simple.within, heartsOnPetals: false, blots: { wide: 1, petals: 0 } };

export interface BouquetSpan {
  readonly first: number;
  readonly kinds: number;
}

export const bouquetSpans = (): readonly BouquetSpan[] =>
  FLOWER_GROUNDS.map((ground, index) => ({ first: FLOWER_GROUNDS.slice(0, index).reduce((sum, before) => sum + BOUQUETS[before].length, 0), kinds: BOUQUETS[ground].length }));
