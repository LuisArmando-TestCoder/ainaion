/** @central What is sown on the floors of the temple: the grass and the flowers of the prairie, by the same rules, only thicker. TEMPLE_FLOWERS adds large and small kinds to those of the open land and puts them all in the order of the rainbow, because neighbours in the list keep company: so reds gather in one place, yellows in the next and blues beyond, with a stranger here and there. TEMPLE_FIELD says how thick and how large they stand, how far off they are seen, and from where each is drawn more simply. TEMPLE_GRASS is the grass between them, the layers of the open land, a little shorter and further apart since the flowers cover the ground. */
import { type GrassLayer, GRASS_LAYERS, type GrassLayout, layoutOf } from './grass-field.ts';
import { type FlowerField, FLOWERS_NEAR, type FlowerStage, type StageName, WILDFLOWER_FIELD, type Wildflower, WILDFLOWERS } from './wildflowers.ts';

const FESTIVE: readonly Wildflower[] = [
  { name: 'scarlet daisy', form: 'open', leaf: 'spoon', texture: 'veined', petals: 14, layers: 1, long: 0.044, wide: 0.015, widestAt: 0.7, cup: 0.22, heartShare: 0.3, stem: [0.4, 0.66], petal: '#e8352b', tip: '#ff6a4a', heart: '#f4b41e' },
  { name: 'poppy', form: 'open', leaf: 'cut', texture: 'ringed', petals: 5, layers: 2, long: 0.038, wide: 0.044, widestAt: 0.75, cup: 0.6, heartShare: 0.2, stem: [0.38, 0.6], petal: '#e2261f', tip: '#ff5a36', heart: '#2a1420' },
  { name: 'magenta cosmos', form: 'open', leaf: 'cut', texture: 'veined', petals: 8, layers: 1, long: 0.05, wide: 0.031, widestAt: 0.76, cup: 0.24, heartShare: 0.2, stem: [0.44, 0.7], petal: '#d62a86', tip: '#f56fb4', heart: '#f6c62c' },
  { name: 'rose cosmos', form: 'open', leaf: 'cut', texture: 'silken', petals: 8, layers: 1, long: 0.046, wide: 0.03, widestAt: 0.78, cup: 0.3, heartShare: 0.2, stem: [0.42, 0.68], petal: '#ef7fb6', tip: '#ffc3dd', heart: '#f2b824' },
  { name: 'orange daisy', form: 'open', leaf: 'spoon', texture: 'veined', petals: 16, layers: 1, long: 0.045, wide: 0.014, widestAt: 0.66, cup: 0.18, heartShare: 0.32, stem: [0.38, 0.62], petal: '#f5821a', tip: '#ffb347', heart: '#8a3a10' },
  { name: 'golden daisy', form: 'open', leaf: 'lance', texture: 'silken', petals: 15, layers: 1, long: 0.046, wide: 0.016, widestAt: 0.68, cup: 0.2, heartShare: 0.3, stem: [0.4, 0.66], petal: '#f7c21a', tip: '#ffe35c', heart: '#d9760e' },
  { name: 'lemon cosmos', form: 'open', leaf: 'cut', texture: 'silken', petals: 8, layers: 2, long: 0.04, wide: 0.026, widestAt: 0.76, cup: 0.34, heartShare: 0.2, stem: [0.38, 0.62], petal: '#f4e04a', tip: '#fff6a0', heart: '#e09a18' },
  { name: 'shasta daisy', form: 'open', leaf: 'spoon', texture: 'silken', petals: 18, layers: 1, long: 0.048, wide: 0.014, widestAt: 0.68, cup: 0.14, heartShare: 0.32, stem: [0.42, 0.68], petal: '#f6f3ee', tip: '#ffffff', heart: '#f2ba20' },
  { name: 'baby\'s breath', form: 'cluster', leaf: 'strap', texture: 'silken', petals: 24, layers: 1, long: 0.008, wide: 0.07, widestAt: 0.5, cup: 1.1, heartShare: 0, stem: [0.46, 0.74], petal: '#f4f2f6', tip: '#ffffff', heart: '#e9eedd' },
  { name: 'sky daisy', form: 'open', leaf: 'lance', texture: 'veined', petals: 14, layers: 1, long: 0.047, wide: 0.017, widestAt: 0.7, cup: 0.2, heartShare: 0.28, stem: [0.4, 0.66], petal: '#2f8fe8', tip: '#7cc6ff', heart: '#f4cf3c' },
  { name: 'indigo aster', form: 'open', leaf: 'lance', texture: 'veined', petals: 12, layers: 2, long: 0.042, wide: 0.014, widestAt: 0.7, cup: 0.3, heartShare: 0.26, stem: [0.38, 0.62], petal: '#3a34b8', tip: '#6a6af0', heart: '#f0b428' },
  { name: 'violet aster', form: 'open', leaf: 'lance', texture: 'silken', petals: 12, layers: 2, long: 0.036, wide: 0.012, widestAt: 0.7, cup: 0.32, heartShare: 0.28, stem: [0.34, 0.58], petal: '#8a3fd0', tip: '#c08cf6', heart: '#f2c430' },
  { name: 'larkspur', form: 'spike', leaf: 'cut', texture: 'speckled', petals: 24, layers: 1, long: 0.03, wide: 0.026, widestAt: 0.55, cup: 0.5, heartShare: 0, stem: [0.56, 0.86], petal: '#4a3fd6', tip: '#8f8cff', heart: '#e6e2ff' },
];

const RAINBOW = ['scarlet daisy', 'pimpernel', 'poppy', 'coral cosmos', 'pink', 'magenta cosmos', 'rose cosmos', 'orange daisy', 'marigold', 'golden daisy', 'buttercup', 'lemon cosmos', 'shasta daisy', 'candytuft', 'ox-eye daisy', 'baby\'s breath', 'windflower', 'forget-me-not', 'sky daisy', 'cornflower', 'larkspur', 'indigo aster', 'violet', 'violet aster', 'lilac spike'] as const;

const ALL = [...WILDFLOWERS, ...FESTIVE];
const known = (name: string): Wildflower => {
  const kind = ALL.find((one) => one.name === name);
  if (!kind) throw new Error(`no flower is called ${name}`);
  return kind;
};
import type { BiomeRules } from './placement-rules.ts';

const MOSS_APART = 0.62;

export const TEMPLE_FLOOR: BiomeRules = {
  borders: [],
  elements: { 'moss cushion': { room: { stem: MOSS_APART / 2, spread: MOSS_APART / 2, from: 0, to: 1 }, suits: [] } },
};

export const TEMPLE_FLOWERS: readonly Wildflower[] = RAINBOW.map(known);

const LEAVES_WITHIN = 6.2;

export const TEMPLE_FIELD: FlowerField = {
  ...WILDFLOWER_FIELD,
  soil: 'temple floors',
  kinds: TEMPLE_FLOWERS,
  sparsest: 0.62,
  densest: 0.96,
  driftMetres: 6,
  drift: [-0.1, 0.5],
  companyMetres: 3.4,
  keepsCompany: 0.62,
  sizes: [1.3, 2.5],
  followsMound: [0.8, 1.05],
  salt: 310,
  keepsOff: 0.06,
  revealed: { within: 15, falls: 2, fadesOver: 1.9 },
  bloomsAround: 6.5,
  tilts: 0.6,
  leavesWithin: LEAVES_WITHIN,
  heartsOnPetals: true,
  blots: { wide: 0.8, petals: 5 },
  roomToSpare: 1.25,
};

export const TEMPLE_FLOWERS_NEAR: GrassLayer = {
  ...FLOWERS_NEAR,
  name: 'temple flowers',
  spacing: 0.17,
  snapCells: 12,
  fadeStart: 22,
  fadeEnd: 32,
};

export const TEMPLE_FLOWER_STAGES: Readonly<Record<Exclude<StageName, 'dot'>, FlowerStage>> = {
  bloom: { within: 3.15, mostCorners: 1_400_000 },
  simple: { within: LEAVES_WITHIN, mostCorners: 450_000 },
  blot: { within: TEMPLE_FLOWERS_NEAR.fadeEnd, mostCorners: 540_000 },
};

const GRASS_SHARE = 0.72;
const GRASS_SPARSER = 1.36;
export const TEMPLE_GRASS: readonly GrassLayer[] = GRASS_LAYERS.map((layer) => ({ ...layer, name: `temple ${layer.name}`, spacing: layer.spacing * GRASS_SPARSER, tallness: layer.tallness * GRASS_SHARE }));

export const TWO_STOREYS_NEED = 1.5;

export function templeLayoutOf(layer: GrassLayer, radius: number): GrassLayout {
  const layout = layoutOf(layer, radius);
  return { ...layout, maxBlades: Math.ceil(layout.maxBlades * TWO_STOREYS_NEED) };
}
