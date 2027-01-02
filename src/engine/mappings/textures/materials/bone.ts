/** @central Old bone that was worn and never cleaned, from the clouds of what it soaked up to the grain between its pores. Its frame is the bone itself, in metres, y up it. It hears how `soiled` a spot is, where dirt sits in every crack and pore, and how `worn`, where hands and straps rubbed it smooth and scratched it. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const BONE_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['soiled', 'worn'],
  bands: [
    { name: 'cloud', like: 'clouds that oil and smoke left in the bone', made: 'creases', metres: 0.03, stands: 0.0006, shades: 0.34, tints: [-0.04, 0, 0.07], heeds: [{ of: 'soiled', by: 0.8 }] },
    { name: 'blot', like: 'blots with a hard edge where it lay wet', made: 'lumps', metres: 0.0125, stands: -0.0003, shades: -0.5, rare: 0.42, worn: 0.7, tints: [0.03, 0, -0.05], heeds: [{ of: 1, by: -1.2 }, { of: 'soiled', by: 0.9 }, { of: 'worn', by: -0.6 }] },
    { name: 'craze', like: 'the net of cracks in bone that dried in the sun', made: 'cracks', metres: 0.0105, stands: 0.00045, shades: 0.75, wide: 0.13, tints: [0, 0, -0.04], alone: 0.5, heeds: [{ of: 1, by: 0.8 }, { of: 'soiled', by: 0.7 }] },
    { name: 'scratch', like: 'scratches that run together where it was dragged', made: 'furrows', metres: 0.0082, stands: 0.0002, shades: 0.5, crisp: 16, ways: [[0.86, 0.42, 0.2], [0.5, -0.8, 0.3]], crosses: 0.8, leans: 0.4, bends: 0.7, tints: [0, 0, 0], alone: 0.15, heeds: [{ of: 3, by: 1.6 }, { of: 'worn', by: 0.7 }] },
    { name: 'pore', like: 'pores, each with its dirt', made: 'lumps', metres: 0.0021, stands: -0.00016, shades: -0.5, rare: 0.45, worn: 0.8, tints: [0.02, 0, -0.04], heeds: [{ of: 3, by: 0.7 }, { of: 'soiled', by: 0.9 }, { of: 'worn', by: -0.6 }] },
    { name: 'grain', like: 'the fine grain between the pores', made: 'creases', metres: 0.0005, stands: 0.00003, shades: 0.16, tints: [0, 0, 0], heeds: [{ of: 1, by: 0.6 }] },
  ],
} as const satisfies LayeredGrammar;
