/** @central Tanned leather, from the shine of a seat that was sat in to its pores. Its frame has z along the back of the hide, x across it and y out of it, in metres. It hears how `damp`, how `worn`, which polishes its crowns and deepens its folds, and how `aged`, which dries and cracks it. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const LEATHER_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'rubbed', like: 'the pale places of an old armchair', made: 'creases', metres: 0.3, stands: 0.003, shades: 0.28, tints: [0.06, 0.01, -0.04], heeds: [{ of: 'worn', by: 0.8 }] },
    { name: 'fold', like: 'the folds where a cushion gives way', made: 'furrows', metres: 0.065, stands: 0.0024, shades: 0.2, crisp: 7, ways: [[0.9, 0.1, 0.3], [0.5, 0.1, 0.8]], crosses: 0.5, leans: 0.5, bends: 1.5, tints: [0, 0, 0], alone: 0.5, heeds: [{ of: 1, by: 0.8 }, { of: 'worn', by: 0.9 }] },
    { name: 'dry', like: 'the cracks of leather nobody has oiled', made: 'cracks', metres: 0.022, stands: 0.0007, shades: 0.4, wide: 0.15, tints: [0.04, 0, -0.02], alone: 0.12, heeds: [{ of: 1, by: 0.8 }, { of: 'aged', by: 1 }] },
    { name: 'pebble', like: 'the pebbled grain of a cowhide', made: 'lumps', metres: 0.0038, stands: 0.0007, shades: 0.36, rare: 0, worn: 0.6, tints: [0.03, 0, 0], heeds: [{ of: 3, by: -0.6 }, { of: 'worn', by: -0.4 }] },
    { name: 'pore', like: 'pores where hair once grew', made: 'lumps', metres: 0.0013, stands: -0.0002, shades: -0.3, rare: 0.4, worn: 0.8, tints: [0, 0, 0] },
  ],
} as const satisfies LayeredGrammar;
