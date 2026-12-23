/** @central The flowers of every biome: PALETTES holds each painted palette as lit colours with the shadowed colour seen beside them, BIOME_PALETTE names the one palette that rules each biome, and FLOWER_KINDS shapes each flower from paints of its biome's palette only. */
import type { GrassLayer } from './grass-field.ts';

export type LitAndShadow = readonly [lit: string, shadow: string];

export const PALETTES = {
  winter: {
    sky: ['#6492e2', '#425985'],
    periwinkle: ['#bbade7', '#4c4574'],
    lilac: ['#cda8df', '#604868'],
    orchid: ['#db97ca', '#734b66'],
    rose: ['#e1b2c3', '#b1717f'],
    peach: ['#e2a294', '#ac7d76'],
    snow: ['#ded1e9', '#9998a2'],
    ice: ['#96b6d0', '#2b4c63'],
    glacier: ['#5394c6', '#356485'],
    amber: ['#e7b766', '#8a4a28'],
  },
  provence: {
    sky: ['#9fb5df', '#5b6fa7'],
    sea: ['#4674c7', '#2135a6'],
    iris: ['#5b43bf', '#463882'],
    plum: ['#6d557c', '#281731'],
    poppy: ['#da8266', '#914f3d'],
    straw: ['#d9be66', '#938347'],
    sand: ['#e5c0ab', '#9b766b'],
    leaf: ['#9ea46d', '#4c523a'],
    cloud: ['#c7c8d5', '#6d6e72'],
  },
  stormlight: {
    wheat: ['#ddc374', '#7e6f46'],
    gold: ['#ecd163', '#cca947'],
    moss: ['#a3a942', '#5e6430'],
    ember: ['#d38d5c', '#845031'],
    clay: ['#bc9175', '#563e30'],
    slate: ['#696789', '#49476c'],
    ash: ['#a49794', '#434140'],
  },
  abyss: {
    lagoon: ['#5fa4ad', '#112f3b'],
    seafoam: ['#7cdcc9', '#346f69'],
    glow: ['#83f9ab', '#468f5f'],
    lime: ['#99ed61', '#5e9b46'],
    pearl: ['#daf2e7', '#97a696'],
    deep: ['#0c233e', '#01061b'],
  },
  neon: {
    ultraviolet: ['#6627ca', '#15025e'],
    violet: ['#922be3', '#58158a'],
    cobalt: ['#1d3cb0', '#09155c'],
    pink: ['#eb87cd', '#8b2378'],
    lime: ['#b2d355', '#92b14b'],
    cyan: ['#4994c2', '#255676'],
  },
} as const satisfies Record<string, Record<string, LitAndShadow>>;

export type PaletteName = keyof typeof PALETTES;

export const FLORA_BIOMES = ['meadow', 'sand', 'snow', 'rock'] as const;
export type FloraBiome = (typeof FLORA_BIOMES)[number];

export const BIOME_PALETTE: Readonly<Record<FloraBiome, PaletteName>> = {
  meadow: 'provence',
  sand: 'stormlight',
  snow: 'winter',
  rock: 'abyss',
};

export const FLOWER_DENSITY: Readonly<Record<FloraBiome, number>> = { meadow: 0.6, sand: 0.1, snow: 0.2, rock: 0.16 };

export interface FlowerKind {
  readonly name: string;
  readonly biome: FloraBiome;
  readonly petals: number;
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
}

export const MAX_PETALS = 12;

export const FLOWER_KINDS: readonly FlowerKind[] = [
  { name: 'poppy', biome: 'meadow', petals: 5, petalLength: 0.075, petalWidth: 0.085, pointed: 0.55, cup: 0.9, spire: 0, stem: [0.28, 0.5], petal: 'poppy', petalTip: 'sand', heart: 'plum', stalk: 'leaf', frozen: false },
  { name: 'iris', biome: 'meadow', petals: 6, petalLength: 0.08, petalWidth: 0.05, pointed: 0.6, cup: 0.55, spire: 0, stem: [0.3, 0.55], petal: 'iris', petalTip: 'sea', heart: 'straw', stalk: 'leaf', frozen: false },
  { name: 'daisy', biome: 'meadow', petals: 12, petalLength: 0.06, petalWidth: 0.022, pointed: 0.6, cup: 0.15, spire: 0, stem: [0.2, 0.42], petal: 'cloud', petalTip: 'cloud', heart: 'straw', stalk: 'leaf', frozen: false },
  { name: 'lupin', biome: 'meadow', petals: 12, petalLength: 0.04, petalWidth: 0.036, pointed: 0.45, cup: 0.6, spire: 0.55, stem: [0.4, 0.7], petal: 'sea', petalTip: 'iris', heart: 'cloud', stalk: 'leaf', frozen: false },
  { name: 'buttercup', biome: 'meadow', petals: 5, petalLength: 0.04, petalWidth: 0.045, pointed: 0.7, cup: 0.5, spire: 0, stem: [0.16, 0.3], petal: 'straw', petalTip: 'straw', heart: 'poppy', stalk: 'leaf', frozen: false },
  { name: 'dune primrose', biome: 'sand', petals: 4, petalLength: 0.055, petalWidth: 0.065, pointed: 0.6, cup: 0.55, spire: 0, stem: [0.08, 0.18], petal: 'gold', petalTip: 'wheat', heart: 'ember', stalk: 'moss', frozen: false },
  { name: 'ember verbena', biome: 'sand', petals: 5, petalLength: 0.035, petalWidth: 0.034, pointed: 0.65, cup: 0.25, spire: 0, stem: [0.05, 0.12], petal: 'ember', petalTip: 'clay', heart: 'gold', stalk: 'moss', frozen: false },
  { name: 'frost star', biome: 'snow', petals: 6, petalLength: 0.085, petalWidth: 0.03, pointed: 0.25, cup: 0.3, spire: 0, stem: [0.1, 0.24], petal: 'ice', petalTip: 'snow', heart: 'glacier', stalk: 'periwinkle', frozen: true },
  { name: 'rime bell', biome: 'snow', petals: 5, petalLength: 0.06, petalWidth: 0.05, pointed: 0.75, cup: 1.25, spire: 0, stem: [0.14, 0.3], petal: 'lilac', petalTip: 'snow', heart: 'sky', stalk: 'periwinkle', frozen: true },
  { name: 'ice plume', biome: 'snow', petals: 12, petalLength: 0.05, petalWidth: 0.014, pointed: 0.3, cup: 0.7, spire: 0.7, stem: [0.2, 0.38], petal: 'snow', petalTip: 'ice', heart: 'glacier', stalk: 'periwinkle', frozen: true },
  { name: 'frozen rose', biome: 'snow', petals: 8, petalLength: 0.05, petalWidth: 0.05, pointed: 0.6, cup: 0.95, spire: 0, stem: [0.12, 0.26], petal: 'rose', petalTip: 'snow', heart: 'orchid', stalk: 'periwinkle', frozen: true },
  { name: 'seafoam cushion', biome: 'rock', petals: 5, petalLength: 0.03, petalWidth: 0.03, pointed: 0.6, cup: 0.3, spire: 0, stem: [0.04, 0.1], petal: 'seafoam', petalTip: 'pearl', heart: 'lime', stalk: 'lagoon', frozen: false },
  { name: 'lagoon bell', biome: 'rock', petals: 5, petalLength: 0.055, petalWidth: 0.04, pointed: 0.7, cup: 1.1, spire: 0, stem: [0.06, 0.14], petal: 'lagoon', petalTip: 'seafoam', heart: 'glow', stalk: 'deep', frozen: false },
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
  frostGlint: 2.2,
  bloomScale: 2.6,
  stemScale: 1.35,
  driftFrom: -0.35,
  driftFull: 0.3,
} as const;

export type Colour = readonly [number, number, number];

export function kindsOf(biome: FloraBiome): readonly FlowerKind[] {
  return FLOWER_KINDS.filter((kind) => kind.biome === biome);
}

export function paintsOf(kind: FlowerKind): readonly string[] {
  return [kind.petal, kind.petalTip, kind.heart, kind.stalk];
}

export function paintOf(biome: FloraBiome, paint: string): LitAndShadow {
  const palette: Readonly<Record<string, LitAndShadow>> = PALETTES[BIOME_PALETTE[biome]];
  const found = palette[paint];
  if (!found) throw new Error(`the ${BIOME_PALETTE[biome]} palette that rules ${biome} has no paint called ${paint}`);
  return found;
}

export function linearOf(hex: string): Colour {
  const channel = (at: number): number => {
    const encoded = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

export function brightnessOf(colour: Colour): number {
  return 0.2126 * colour[0] + 0.7152 * colour[1] + 0.0722 * colour[2];
}

export function litColour(biome: FloraBiome, paint: string): Colour {
  return linearOf(paintOf(biome, paint)[0]);
}

export function shadeHue(biome: FloraBiome, paint: string): Colour {
  const [lit, shadow] = paintOf(biome, paint).map(linearOf) as [Colour, Colour];
  const lift = brightnessOf(lit) / Math.max(brightnessOf(shadow), 1e-4);
  return [Math.min(1, shadow[0] * lift), Math.min(1, shadow[1] * lift), Math.min(1, shadow[2] * lift)];
}
