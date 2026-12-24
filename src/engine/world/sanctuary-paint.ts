/** @central The paints of a sanctuary. The tree takes its pinks, corals and creams from the flamingo sunset and winter palettes with a little deep plum for shade, so its light and shadow are two families of hue and never the same colour darkened. Everything green inside is the green of the biome outside pushed most of the way to one lush garden green, and the flowers are the accents of the biome's own palette. */
import { blended, linearOf, type Colour } from './colour.ts';
import type { FloraBiome } from './palettes.ts';
import { paintOf, paletteOf, dayPaletteOf } from './palettes.ts';
import { coloured, type Paint } from './palette-harmony.ts';

const litOf = (paints: readonly Paint[], name: string): Colour => paints.find((paint) => paint.name === name)!.lit;
const shadowOf = (paints: readonly Paint[], name: string): Colour => paints.find((paint) => paint.name === name)!.shadow;
const sunset = paletteOf('flamingoSunset');
const winter = paletteOf('winter');

export const TREE_PAINT = {
  lit: [litOf(sunset, 'flamingo'), litOf(winter, 'orchid'), litOf(sunset, 'cream'), litOf(winter, 'rose'), litOf(winter, 'peach')],
  shade: [litOf(sunset, 'magenta'), shadowOf(sunset, 'flamingo'), shadowOf(sunset, 'magenta'), shadowOf(winter, 'orchid')],
  spark: [litOf(sunset, 'gold'), litOf(sunset, 'apricot'), litOf(winter, 'sky')],
  bark: [linearOf('#5b3a4a'), linearOf('#7c4f56'), linearOf('#3f2a3f'), linearOf('#94686a')],
  strand: [litOf(winter, 'orchid'), litOf(sunset, 'flamingo'), litOf(sunset, 'magenta')],
} as const satisfies Record<string, readonly Colour[]>;

export const LUSH = { green: '#5fa345', deep: '#2f6b3a', bright: '#9ccb52', pushedGreen: 0.72 } as const;

export const STONE_PAINT = {
  pale: [linearOf('#cbbfae'), linearOf('#b8ab9d'), linearOf('#d6c6b4'), linearOf('#a99fa0')],
  paver: [linearOf('#b5a896'), linearOf('#a3988c'), linearOf('#c4b49f'), linearOf('#968e8c')],
  soil: [linearOf('#3f4a2a'), linearOf('#4c5a2e'), linearOf('#36442b')],
  inlay: linearOf('#e6cf9a'),
  rust: linearOf('#a5623a'),
  verdigris: linearOf('#5b9088'),
} as const;

const LEAF_OF: Readonly<Record<FloraBiome, Colour>> = {
  meadow: paintOf('meadow', 'leaf').lit,
  sand: paintOf('sand', 'moss').lit,
  snow: paintOf('snow', 'glacier').lit,
  rock: paintOf('rock', 'moss').lit,
};

export interface FloraPaint {
  readonly greens: readonly Colour[];
  readonly flowers: readonly Colour[];
}

const mixed = new Map<FloraBiome, FloraPaint>();

function mixFor(biome: FloraBiome): FloraPaint {
  const pushed = [LUSH.green, LUSH.deep, LUSH.bright].map((green) => blended(LEAF_OF[biome], linearOf(green), LUSH.pushedGreen));
  return { greens: pushed, flowers: [...paletteOf(dayPaletteOf(biome)).filter(coloured).map((paint) => paint.lit), ...TREE_PAINT.lit.slice(0, 2)] };
}

export function floraPaintOf(biome: FloraBiome): FloraPaint {
  const paint = mixed.get(biome) ?? mixFor(biome);
  mixed.set(biome, paint);
  return paint;
}
