/** @central What a floor of dried salt is made of, within a plate of it: where the plates end is known to salt-land.ts and its shaders. Brine that rises through the crust blooms in low crusts, the bloom is a heap of small cubes, and dust lies in its hollows. Where the floor is `damp` the bloom has sunk back and only the grains are left. Every size divides SOIL_WRAPS. */
import type { FractalGrammar } from '../fractal.wgsl.ts';

export const SALT_GRAMMAR = {
  spares: { pixel: 0.006, most: 3 },
  wanders: { metres: 1, by: 0 },
  raised: true,
  hears: ['damp'],
  bands: [
    { name: 'stain', like: 'grey and white clouds where a puddle dried last', made: 'creases', metres: 0.96, stands: 0.006, shades: 0.14, tints: [0.03, 0, -0.04] },
    { name: 'bloom', like: 'the low crusts that brine pushes up as it dries', made: 'lumps', metres: 0.16, stands: 0.014, shades: 0.24, rare: 0.18, worn: 1.2, tints: [0.01, 0, -0.01], heeds: [{ of: 1, by: 0.8 }, { of: 'damp', by: -0.8 }] },
    { name: 'popcorn', like: 'knobs of salt the size of a pea', made: 'lumps', metres: 0.032, stands: 0.007, shades: 0.3, rare: 0, worn: 1, follows: 0.2, tints: [0.01, 0, -0.01], heeds: [{ of: 2, by: 0.7 }, { of: 'damp', by: -0.4 }] },
    { name: 'cube', like: 'the single cubes of salt', made: 'lumps', metres: 0.005, stands: 0.0013, shades: 0.34, rare: 0, worn: 0.7, tints: [0, 0, 0.01], heeds: [{ of: 1, by: -0.3 }] },
  ],
} as const satisfies FractalGrammar;
