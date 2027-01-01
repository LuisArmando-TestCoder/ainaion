/** @central The little flowers in the silky grass of every ground: few, small and of many colours, sizes and textures. A flower belongs to one cell of the ground and keeps its place at every distance, while it is drawn ever more simply: `bloom` has layered petals with veins or speckles, `simple` a few plain petals, and `blot` is one round patch of its mean colour, which `FLOWER_DOTS` carries on towards the horizon, thinner and thinner, and no flower is ever drawn smaller than SMALLEST_DOT allows. A distant field holds far more ground in the same piece of picture, so REVEALED lets fewer of the flowers show the farther they are: they never crowd towards the horizon, and more of them appear, each in its own place, as one comes near. WILDFLOWERS are the kinds of the meadows, and bouquets.ts names those of the other grounds. WILDFLOWER_STAGES says from how far each is seen and how many corners it may cost. It stands a little taller where the coarse clumps of the middle distance would hide it, and sinks to the land where no grass is drawn any more. A flower only takes the light of the sun until a ray finds it: a sunlit spot in the shade of trees or clouds, by the same rule as the light butterflies of SUNWINGS. Then it glows, and SUN_TOUCH says how. */
import type { LeafForm } from './flower-habit.ts';
import { CLUMPS, type GrassLayer, type Soil } from './grass-field.ts';
import { SUNWINGS } from './sunwings.ts';

export type FlowerForm = 'open' | 'spike' | 'cluster';
export type PetalTexture = 'silken' | 'veined' | 'speckled' | 'ringed';

export const FLOWER_FORMS: readonly FlowerForm[] = ['open', 'spike', 'cluster'];
export const PETAL_TEXTURES: readonly PetalTexture[] = ['silken', 'veined', 'speckled', 'ringed'];

export interface Wildflower {
  readonly name: string;
  readonly form: FlowerForm;
  readonly leaf: LeafForm;
  readonly texture: PetalTexture;
  readonly petals: number;
  readonly layers: number;
  readonly long: number;
  readonly wide: number;
  readonly widestAt: number;
  readonly cup: number;
  readonly heartShare: number;
  readonly stem: readonly [number, number];
  readonly petal: string;
  readonly tip: string;
  readonly heart: string;
}

export const WILDFLOWERS: readonly Wildflower[] = [
  { name: 'ox-eye daisy', form: 'open', leaf: 'spoon', texture: 'silken', petals: 13, layers: 1, long: 0.032, wide: 0.012, widestAt: 0.65, cup: 0.15, heartShare: 0.36, stem: [0.34, 0.56], petal: '#f3f0ea', tip: '#ffffff', heart: '#f0b81c' },
  { name: 'windflower', form: 'open', leaf: 'cut', texture: 'veined', petals: 6, layers: 1, long: 0.036, wide: 0.032, widestAt: 0.6, cup: 0.45, heartShare: 0.2, stem: [0.3, 0.48], petal: '#e9e6f2', tip: '#ffffff', heart: '#eec23a' },
  { name: 'buttercup', form: 'open', leaf: 'cut', texture: 'silken', petals: 5, layers: 2, long: 0.02, wide: 0.022, widestAt: 0.7, cup: 0.7, heartShare: 0.26, stem: [0.3, 0.54], petal: '#f3c614', tip: '#ffe04a', heart: '#d99a10' },
  { name: 'marigold', form: 'open', leaf: 'lance', texture: 'ringed', petals: 8, layers: 2, long: 0.028, wide: 0.015, widestAt: 0.65, cup: 0.35, heartShare: 0.28, stem: [0.28, 0.5], petal: '#ee7a14', tip: '#ffa52e', heart: '#b8480c' },
  { name: 'coral cosmos', form: 'open', leaf: 'cut', texture: 'veined', petals: 8, layers: 1, long: 0.036, wide: 0.022, widestAt: 0.72, cup: 0.3, heartShare: 0.22, stem: [0.38, 0.62], petal: '#e9603c', tip: '#f79a72', heart: '#f2b02a' },
  { name: 'pink', form: 'open', leaf: 'strap', texture: 'ringed', petals: 5, layers: 2, long: 0.026, wide: 0.026, widestAt: 0.82, cup: 0.25, heartShare: 0.14, stem: [0.3, 0.5], petal: '#e8718f', tip: '#f7b3c2', heart: '#b52a55' },
  { name: 'pimpernel', form: 'open', leaf: 'oval', texture: 'speckled', petals: 5, layers: 1, long: 0.013, wide: 0.012, widestAt: 0.6, cup: 0.3, heartShare: 0.28, stem: [0.26, 0.42], petal: '#d8302a', tip: '#ee5a3c', heart: '#6e1a3c' },
  { name: 'cornflower', form: 'open', leaf: 'lance', texture: 'veined', petals: 10, layers: 2, long: 0.027, wide: 0.013, widestAt: 0.82, cup: 0.5, heartShare: 0.26, stem: [0.36, 0.6], petal: '#3d56d2', tip: '#7088f2', heart: '#4a2f9c' },
  { name: 'violet', form: 'open', leaf: 'oval', texture: 'speckled', petals: 5, layers: 1, long: 0.02, wide: 0.018, widestAt: 0.62, cup: 0.3, heartShare: 0.18, stem: [0.24, 0.4], petal: '#7a4cc0', tip: '#a98be6', heart: '#f3d35a' },
  { name: 'forget-me-not', form: 'cluster', leaf: 'lance', texture: 'silken', petals: 16, layers: 1, long: 0.01, wide: 0.034, widestAt: 0.5, cup: 0.8, heartShare: 0, stem: [0.28, 0.46], petal: '#6f92ee', tip: '#a9c0fa', heart: '#f6e27a' },
  { name: 'candytuft', form: 'cluster', leaf: 'spoon', texture: 'silken', petals: 22, layers: 1, long: 0.012, wide: 0.042, widestAt: 0.5, cup: 0.55, heartShare: 0, stem: [0.36, 0.6], petal: '#f1eef0', tip: '#ffffff', heart: '#d9d98a' },
  { name: 'lilac spike', form: 'spike', leaf: 'oval', texture: 'speckled', petals: 24, layers: 1, long: 0.022, wide: 0.02, widestAt: 0.55, cup: 0.5, heartShare: 0, stem: [0.46, 0.72], petal: '#a87ac8', tip: '#d3b2e6', heart: '#7c4aa6' },
];

export const MOST_PETALS = 24;
export const FEWEST_PETALS = 8;

export const WILDFLOWER_FIELD = {
  sparsest: 0.3,
  densest: 0.6,
  driftMetres: 13,
  drift: [0.05, 0.55],
  companyMetres: 5,
  keepsCompany: 0.55,
  sizes: [0.8, 1.6],
  followsMound: [0.6, 0.86],
  tallerInClearings: 1.25,
  overClumps: { from: 5, by: 16, times: 1.4 },
  onBareLand: { from: CLUMPS.fadeStart, by: CLUMPS.fadeEnd, times: 0.4 },
  roomToSpare: 1.25,
  salt: 280,
} as const;

const PLACES = { spacing: 1.1, snapCells: 8, salt: 0, tallness: 1, tufts: 1, groundLight: 0.4, width: 0.004 } as const;

export const FLOWERS_NEAR: GrassLayer = {
  ...PLACES,
  name: 'wildflowers',
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 38,
  fadeEnd: 44,
  cameraFadeStart: 60,
  cameraFadeEnd: 90,
  visibleFrom: 150,
};

export const FLOWER_DOTS: GrassLayer = {
  ...PLACES,
  name: 'wildflower dots',
  growsFrom: 38,
  grownBy: 44,
  fadeStart: 90,
  fadeEnd: 110,
  cameraFadeStart: 170,
  cameraFadeEnd: 210,
  visibleFrom: 400,
};

export const REVEALED = { within: 7, falls: 3, fadesOver: 1.9 } as const;

export function revealedShare(away: number): number {
  return Math.min((REVEALED.within / Math.max(away, REVEALED.within)) ** REVEALED.falls, 1);
}

export type StageName = 'bloom' | 'simple' | 'blot' | 'dot';

export interface FlowerStage {
  readonly within: number;
  readonly mostCorners: number;
}

export const WILDFLOWER_STAGES: Readonly<Record<StageName, FlowerStage>> = {
  bloom: { within: 4.9, mostCorners: 70_000 },
  simple: { within: 14, mostCorners: 40_000 },
  blot: { within: FLOWERS_NEAR.fadeEnd, mostCorners: 40_000 },
  dot: { within: FLOWER_DOTS.fadeEnd, mostCorners: 180_000 },
};

export const BLOOMS_AROUND = 11;
export const SMALLEST_DOT = { pixels: 0.8, grows: 3.5 } as const;

export interface FlowerField {
  readonly soil: Soil;
  readonly kinds: readonly Wildflower[];
  readonly sparsest: number;
  readonly densest: number;
  readonly driftMetres: number;
  readonly drift: readonly [from: number, by: number];
  readonly companyMetres: number;
  readonly keepsCompany: number;
  readonly sizes: readonly [least: number, most: number];
  readonly followsMound: readonly [low: number, high: number];
  readonly tallerInClearings: number;
  readonly overClumps: { readonly from: number; readonly by: number; readonly times: number };
  readonly onBareLand: { readonly from: number; readonly by: number; readonly times: number };
  readonly roomToSpare: number;
  readonly salt: number;
  readonly keepsOff: number;
  readonly revealed: { readonly within: number; readonly falls: number; readonly fadesOver: number };
  readonly bloomsAround: number;
  readonly tilts: number;
  readonly leavesWithin: number;
  readonly heartsOnPetals: boolean;
  readonly blots: { readonly wide: number; readonly petals: number };
}

export const SUN_TOUCH = {
  around: SUNWINGS.ray.spread,
  lit: SUNWINGS.ray.lit,
  shadedAround: SUNWINGS.ray.darkAround,
  cloudsApart: 11,
  cloudShade: [0.12, 0.4],
  sunFrom: 0.02,
  sunBy: 0.16,
  glow: 7,
  whitens: 0.15,
  swells: 0.2,
  breathes: 0.18,
  breathSeconds: 3.4,
} as const;
