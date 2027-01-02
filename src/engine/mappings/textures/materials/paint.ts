/** @central Oil paint that has been out on wood for years, from bleached clouds to the chalk that comes off on a hand. Its frame is the board under it: z along the grain. It hears how `damp`, how `worn` and how `aged` it is. Where it has let go altogether is not in this list: that is asked of the wood below, in weathered-wood.wgsl.ts, since paint leaves the hard years and the splits first. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const OLD_PAINT_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'bleach', like: 'clouds where the sun took the colour', made: 'creases', metres: 0.31, stands: 0, shades: 0.2, tints: [0.05, 0, -0.03], heeds: [{ of: 'aged', by: 0.8 }] },
    { name: 'craze', like: 'long fine cracks in the paint of an old boat, along its planks', made: 'plates', metres: 0.013, longer: 11, cut: 0.05, stands: 0.00022, shades: 0.24, tints: [0, 0, 0], alone: 0.35, heeds: [{ of: 'aged', by: 0.9 }] },
    { name: 'brush', like: 'the stripes a stiff brush left', made: 'plates', metres: 0.0034, longer: 26, cut: 0.6, stands: 0.00007, shades: 0.09, tints: [0, 0, 0] },
    { name: 'chalk', like: 'chalky dust in the pores of paint', made: 'creases', metres: 0.0011, stands: 0.00002, shades: 0.1, tints: [0, 0, 0], heeds: [{ of: 'aged', by: 0.8 }, { of: 'worn', by: -0.5 }] },
  ],
} as const satisfies LayeredGrammar;
