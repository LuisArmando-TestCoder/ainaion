/** @central The flowers of every biome: FLOWER_KINDS shapes each flower from paints of the daytime palette that rules its biome, and nothing else; the palettes themselves live in palettes.ts. */
import { brightnessOf, type Colour } from './colour.ts';
import type { GrassLayer } from './grass-field.ts';
import { paintOf, type FloraBiome } from './palettes.ts';

export const FLOWER_DENSITY: Readonly<Record<FloraBiome, number>> = { meadow: 0.6, sand: 0.035, snow: 0.02, rock: 0.12 };

export interface FlowerKind {
  readonly name: string;
  readonly biome: FloraBiome;
  readonly petals: number;
  readonly layers: number;
  readonly petalLength: number;
  readonly petalWidth: number;
  readonly pointed: number;
  readonly cup: number;
  readonly spire: number;
  readonly stem: readonly [number, number];
  readonly petal: string;
  readonly petalTip: string;
  readonly heart: string;
  readonly stalk: string;
  readonly frozen: boolean;
  readonly wild: number;
}

export const MAX_PETALS = 12;
export const MAX_LAYERS = 3;

export const FULL_BLOOM = { within: 4.5, gone: 8, slack: 4, layerShrinks: 0.22, layerLifts: 0.34, curl: 0.32, heartShare: 0.24, baseShade: 0.66, heartSpreads: 0.4, petalVariety: 0.3, spireTop: 0.5 } as const;

export const FLOWER_KINDS: readonly FlowerKind[] = [
  { name: 'poppy', biome: 'meadow', petals: 5, layers: 2, petalLength: 0.075, petalWidth: 0.085, pointed: 0.55, cup: 0.9, spire: 0, stem: [0.28, 0.5], petal: 'poppy', petalTip: 'sand', heart: 'plum', stalk: 'leaf', frozen: false, wild: 0.12 },
  { name: 'iris', biome: 'meadow', petals: 6, layers: 2, petalLength: 0.08, petalWidth: 0.05, pointed: 0.6, cup: 0.55, spire: 0, stem: [0.3, 0.55], petal: 'iris', petalTip: 'sea', heart: 'straw', stalk: 'leaf', frozen: false, wild: 0.12 },
  { name: 'daisy', biome: 'meadow', petals: 12, layers: 3, petalLength: 0.06, petalWidth: 0.022, pointed: 0.6, cup: 0.15, spire: 0, stem: [0.2, 0.42], petal: 'cloud', petalTip: 'cloud', heart: 'straw', stalk: 'leaf', frozen: false, wild: 0.12 },
  { name: 'lupin', biome: 'meadow', petals: 12, layers: 3, petalLength: 0.04, petalWidth: 0.036, pointed: 0.45, cup: 0.6, spire: 0.55, stem: [0.4, 0.7], petal: 'sea', petalTip: 'iris', heart: 'cloud', stalk: 'leaf', frozen: false, wild: 0.12 },
  { name: 'buttercup', biome: 'meadow', petals: 5, layers: 2, petalLength: 0.04, petalWidth: 0.045, pointed: 0.7, cup: 0.5, spire: 0, stem: [0.16, 0.3], petal: 'straw', petalTip: 'straw', heart: 'poppy', stalk: 'leaf', frozen: false, wild: 0.12 },
  { name: 'dune primrose', biome: 'sand', petals: 4, layers: 2, petalLength: 0.13, petalWidth: 0.14, pointed: 0.6, cup: 0.55, spire: 0, stem: [0.22, 0.5], petal: 'gold', petalTip: 'wheat', heart: 'ember', stalk: 'moss', frozen: false, wild: 0.85 },
  { name: 'ember verbena', biome: 'sand', petals: 5, layers: 2, petalLength: 0.1, petalWidth: 0.075, pointed: 0.65, cup: 0.25, spire: 0, stem: [0.16, 0.4], petal: 'ember', petalTip: 'clay', heart: 'gold', stalk: 'moss', frozen: false, wild: 0.85 },
  { name: 'frost star', biome: 'snow', petals: 6, layers: 1, petalLength: 0.04, petalWidth: 0.014, pointed: 0.25, cup: 0.3, spire: 0, stem: [0.05, 0.11], petal: 'ice', petalTip: 'snow', heart: 'glacier', stalk: 'periwinkle', frozen: true, wild: 0.7 },
  { name: 'rime bell', biome: 'snow', petals: 5, layers: 1, petalLength: 0.028, petalWidth: 0.024, pointed: 0.75, cup: 1.25, spire: 0, stem: [0.06, 0.13], petal: 'lilac', petalTip: 'snow', heart: 'sky', stalk: 'periwinkle', frozen: true, wild: 0.7 },
  { name: 'ice plume', biome: 'snow', petals: 12, layers: 2, petalLength: 0.024, petalWidth: 0.008, pointed: 0.3, cup: 0.7, spire: 0.7, stem: [0.09, 0.17], petal: 'snow', petalTip: 'ice', heart: 'glacier', stalk: 'periwinkle', frozen: true, wild: 0.7 },
  { name: 'frozen rose', biome: 'snow', petals: 8, layers: 3, petalLength: 0.024, petalWidth: 0.024, pointed: 0.6, cup: 0.95, spire: 0, stem: [0.05, 0.12], petal: 'rose', petalTip: 'snow', heart: 'orchid', stalk: 'periwinkle', frozen: true, wild: 0.7 },
  { name: 'alpine cushion', biome: 'rock', petals: 5, layers: 2, petalLength: 0.03, petalWidth: 0.03, pointed: 0.6, cup: 0.3, spire: 0, stem: [0.04, 0.1], petal: 'rose', petalTip: 'blush', heart: 'sandstone', stalk: 'moss', frozen: false, wild: 0.8 },
  { name: 'mint bell', biome: 'rock', petals: 5, layers: 1, petalLength: 0.055, petalWidth: 0.04, pointed: 0.7, cup: 1.1, spire: 0, stem: [0.06, 0.14], petal: 'mint', petalTip: 'porcelain', heart: 'lagoon', stalk: 'moss', frozen: false, wild: 0.8 },
];

export const FLOWERS: GrassLayer = {
  name: 'flowers',
  spacing: 0.6,
  snapCells: 8,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 30,
  fadeEnd: 42,
  width: 0.018,
  tufts: 1,
  tallness: 1,
  groundLight: 0.55,
  cameraFadeStart: 55,
  cameraFadeEnd: 85,
  visibleFrom: 140,
  salt: 23,
};

export const FLOWER_DRIFTS = {
  metres: 9,
  speciesMetres: 26,
  sparsest: 0.12,
  sway: 0.35,
  frostGlint: 3.5,
  crystalSparkle: 6,
  sparklesPerMetre: 260,
  sparkleBlinksPerSecond: 5,
  goneByLens: 0.7,
  clearOfLens: 3,
  bloomScale: 2.6,
  stemScale: 1.35,
  driftFrom: -0.35,
  driftFull: 0.3,
} as const;

export function kindsOf(biome: FloraBiome): readonly FlowerKind[] {
  return FLOWER_KINDS.filter((kind) => kind.biome === biome);
}

export function paintsOf(kind: FlowerKind): readonly string[] {
  return [kind.petal, kind.petalTip, kind.heart, kind.stalk];
}

export function litColour(biome: FloraBiome, paint: string): Colour {
  return paintOf(biome, paint).lit;
}

export function shadeHue(biome: FloraBiome, paint: string): Colour {
  const { lit, shadow } = paintOf(biome, paint);
  const lift = brightnessOf(lit) / Math.max(brightnessOf(shadow), 1e-4);
  return [Math.min(1, shadow[0] * lift), Math.min(1, shadow[1] * lift), Math.min(1, shadow[2] * lift)];
}
