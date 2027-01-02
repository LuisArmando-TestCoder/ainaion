/** @central What earth is made of, from the swells of a field to the single grain. One rule repeats at five sizes, each a quarter of the one before: lumps lie in a heap, lighter and drier on their crowns, darker and damper between, and the smaller ones gather in the hollows of the larger and lie along their slopes. So a grain is a shade of its crumb, and a crumb of its clod. The earth hears its place: where it is `packed` by feet the clods are trodden flat and it cracks, and where it is `damp` its crumbs cling together and the dust is gone. `ROOTED_SOIL_GRAMMAR` is the same earth under grass: roots hold its clods together, nothing cracks, and the blades hide what its lumps cast, so it has fewer layers and costs less. `SOIL_PAINT` is how the place colours it, as shares of the earth a planet names for itself: `rich` with what has rotted in it, and dark when damp, which `soils` what lies on it as well; earth `clings` to the foot of stones, more where a place is old. `SOIL_LITTER` is what lies loose on it. Every size divides SOIL_WRAPS, so the earth can be counted from near the lens anywhere on a planet. */
import type { FractalGrammar } from '../fractal.wgsl.ts';
import type { StrewnThings } from '../strewn.wgsl.ts';

export const SOIL_WRAPS = 96;

export const SOIL_PAINT = { dry: [0.74, 0.69, 0.66], rich: [0.34, 0.31, 0.32], damp: [0.5, 0.46, 0.44], soils: 0.62, clings: 0.65, usual: 0.35, enriches: 0.5 } as const;

export const SOIL_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  raised: true,
  hears: ['packed', 'damp'],
  bands: [
    { name: 'patch', like: 'the damp and dry patches of a ploughed field', made: 'creases', metres: 1.6, stands: 0.03, shades: 0.42, tints: [0.04, 0, -0.05] },
    { name: 'heave', like: 'the low swells a plough or many feet leave', made: 'lumps', metres: 0.8, stands: 0.07, shades: 0.45, rare: 0, tints: [0.03, 0, -0.03], heeds: [{ of: 1, by: 0.5 }, { of: 'packed', by: -0.5 }] },
    { name: 'crack', like: 'the cracks in a dry path', made: 'cracks', metres: 0.4, stands: 0.02, shades: 0.75, wide: 0.27, tints: [0, 0, 0], alone: 0, heeds: [{ of: 'packed', by: 1 }, { of: 'damp', by: -1 }, { of: 2, by: 0.8 }] },
    { name: 'clod', like: 'clods that a spade has turned over', made: 'lumps', metres: 0.2, stands: 0.066, shades: 0.52, rare: 0, worn: 1.5, casts: true, follows: 0.25, tints: [0.08, 0.03, -0.06], heeds: [{ of: 3, by: 0.4 }, { of: 2, by: 0.8 }, { of: 'packed', by: -0.85 }] },
    { name: 'crumb', like: 'crumbs of earth that broke off a clod and rolled to its foot', made: 'lumps', metres: 0.05, stands: 0.0125, shades: 0.45, rare: 0, worn: 1.2, washes: 0.25, tints: [0.06, 0.02, -0.04], heeds: [{ of: 1, by: -0.9 }, { of: 4, by: 0.7 }, { of: 'packed', by: -0.68 }] },
    { name: 'grain', like: 'the coarse grains that a crumb is baked from', made: 'lumps', metres: 0.0125, stands: 0.0036, shades: 0.45, rare: 0, worn: 1, washes: 0.2, tints: [0.1, 0.02, -0.08], heeds: [{ of: 1, by: -0.7 }, { of: 2, by: -0.5 }, { of: 'packed', by: -0.35 }, { of: 'damp', by: -0.3 }] },
    { name: 'dust', like: 'the finest grains, seen with a lens', made: 'lumps', metres: 0.003125, stands: 0.0009, shades: 0.5, rare: 0, worn: 0.7, washes: 0.2, tints: [0.2, 0.04, -0.14], heeds: [{ of: 1, by: -0.4 }, { of: 'damp', by: -0.5 }] },
  ],
} as const satisfies FractalGrammar;

export const ROOTED_SOIL_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  raised: true,
  spares: { pixel: 0.004, most: 3 },
  hears: ['packed', 'damp'],
  bands: [
    { name: 'patch', like: 'places where the grass has thinned and the earth has dried', made: 'creases', metres: 1.6, stands: 0.03, shades: 0.42, tints: [0.04, 0, -0.05] },
    { name: 'clod', like: 'humps that roots hold together', made: 'lumps', metres: 0.2, stands: 0.05, shades: 0.5, rare: 0, worn: 1.5, tints: [0.08, 0.03, -0.06], heeds: [{ of: 1, by: 0.8 }, { of: 'packed', by: -0.6 }] },
    { name: 'crumb', like: 'crumbs of earth that worms have cast up', made: 'lumps', metres: 0.05, stands: 0.0125, shades: 0.45, rare: 0, worn: 1.2, washes: 0.25, tints: [0.06, 0.02, -0.04], heeds: [{ of: 1, by: -0.9 }, { of: 2, by: 0.7 }, { of: 'packed', by: -0.5 }] },
    { name: 'grain', like: 'the coarse grains that a crumb is baked from', made: 'lumps', metres: 0.0125, stands: 0.0036, shades: 0.45, rare: 0, worn: 1, washes: 0.2, tints: [0.1, 0.02, -0.08], heeds: [{ of: 1, by: -0.7 }, { of: 2, by: -0.5 }, { of: 'damp', by: -0.3 }] },
    { name: 'dust', like: 'the finest grains, seen with a lens', made: 'lumps', metres: 0.003125, stands: 0.0009, shades: 0.5, rare: 0, worn: 0.7, washes: 0.2, tints: [0.2, 0.04, -0.14], heeds: [{ of: 1, by: -0.4 }, { of: 'damp', by: -0.5 }] },
  ],
} as const satisfies FractalGrammar;

export const SOIL_LITTER = {
  salt: 1301,
  hears: ['packed', 'damp', 'rich'],
  things: [
    { name: 'crumbled', like: 'small crumbs that rolled off a clod', metres: 0.06, long: 0.16, wide: 0.13, stands: 0.1, share: 0.5, bends: 0, rough: 1, paints: [[0.4, 0.37, 0.36], [0.8, 0.74, 0.7]], heeds: [{ of: 'packed', by: -0.4 }] },
    { name: 'straw', like: 'dry straw and dead grass blown onto a path', metres: 0.16, long: 0.25, wide: 0.011, stands: 0.01, share: 0.45, bends: 7, paints: [[0.8, 0.86, 0.8], [1.15, 1.25, 1.15]], alone: 0.35, heeds: [{ of: 'rich', by: 0.9 }] },
    { name: 'rootlet', like: 'broken roots and bits of bark', metres: 0.12, long: 0.25, wide: 0.02, stands: 0.016, share: 0.35, bends: 5, paints: [[0.16, 0.14, 0.13], [0.36, 0.33, 0.32]], alone: 0.2, heeds: [{ of: 'rich', by: 1 }] },
    { name: 'pebble', like: 'small worn stones that the rain has washed out', metres: 0.096, long: 0.2, wide: 0.15, stands: 0.1, share: 0.22, bends: 0, rough: 0.7, paints: [[0.3, 0.42, 0.6], [0.6, 0.78, 1.02]], alone: 0.8, heeds: [{ of: 'damp', by: 0.6 }] },
    { name: 'stone', like: 'a stone half sunk in a path', metres: 0.32, long: 0.17, wide: 0.13, stands: 0.07, share: 0.12, bends: 0, rough: 1, paints: [[0.34, 0.45, 0.62], [0.56, 0.72, 0.94]] },
  ],
} as const satisfies StrewnThings;
