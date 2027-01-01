/** @central The horn of a great beak that has been used for a long life. Its frame runs along z from the brow to the hook, with x to the side and y up, so the growth lines lie round it and the splits run down to the point. It hears how `worn` a spot is, where the sheets lift and the scratches crowd, and how `soiled`, where the stains gather. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const BEAK_GRAMMAR = {
  wanders: { metres: 0.7, by: 0.07 },
  hears: ['worn', 'soiled'],
  bands: [
    { name: 'cloud', like: 'milky, amber and grey clouds deep in old horn', made: 'creases', metres: 0.62, stands: 0.004, shades: 0.2, tints: [0.03, 0.1, 0.24] },
    { name: 'growth', like: 'the yearly lines that lie round the beak of an old eagle, half rubbed away', made: 'furrows', metres: 0.36, stands: 0.01, shades: 0.16, crisp: 3, ways: [[0.06, 0.3, 0.95], [0.3, 0.2, 0.93]], crosses: 0, leans: 0.7, bends: 0.8, tints: [0.01, 0.04, 0.08], heeds: [{ of: 1, by: -1.4 }, { of: 'worn', by: -0.6 }] },
    { name: 'stain', like: 'brown stains of old blood and earth that never washed off', made: 'creases', metres: 0.19, stands: 0, shades: 0.3, tints: [-0.05, 0.05, 0.16], alone: 0.7, heeds: [{ of: 1, by: -0.5 }, { of: 2, by: -1 }, { of: 'soiled', by: 1.2 }] },
    { name: 'split', like: 'dry splits that run down a horn from its tip', made: 'furrows', metres: 0.12, stands: 0.0035, shades: 0.26, crisp: 14, ways: [[0.95, 0.25, 0.1], [0.2, 0.95, 0.12]], crosses: 0.25, leans: 0.5, bends: 0.9, tints: [0, 0.03, 0.06], alone: 0.5, heeds: [{ of: 2, by: -1 }, { of: 3, by: -0.5 }, { of: 'worn', by: 1.1 }] },
    { name: 'sheet', like: 'thin sheets of horn that lift at their edges and chip away', made: 'furrows', metres: 0.062, stands: 0.0013, shades: 0.15, crisp: 5, ways: [[0.1, 0.35, 0.92], [0.5, 0.2, 0.84]], crosses: 0, leans: 0.84, bends: 1.2, tints: [0, 0.015, 0.03], alone: 0.5, heeds: [{ of: 2, by: -2 }, { of: 3, by: 1.5 }, { of: 'worn', by: 0.9 }] },
    { name: 'scar', like: 'the scratches of a beak that is whetted on rock', made: 'furrows', metres: 0.03, stands: 0.00025, shades: 0.16, crisp: 16, ways: [[0.3, 0.8, 0.5], [-0.5, 0.6, 0.6]], crosses: 0.8, leans: 0.5, bends: 0.35, tints: [0, -0.01, -0.02], alone: 0.15, heeds: [{ of: 3, by: 1.5 }, { of: 'worn', by: 1 }] },
    { name: 'fibre', like: 'the pale fibres inside a polished horn', made: 'strands', metres: 0.014, stands: 0.00012, shades: 0.06, crisp: 1, branches: 0, curls: 0, tints: [0, 0.015, 0.04], heeds: [{ of: 2, by: 0.8 }, { of: 5, by: 1.4 }] },
    { name: 'pore', like: 'chalky specks where the polish has worn off', made: 'creases', metres: 0.007, stands: 0.0004, shades: 0.14, tints: [0, 0.01, 0.02], alone: 0.5, heeds: [{ of: 2, by: -1.5 }, { of: 4, by: -2 }, { of: 'worn', by: 0.8 }] },
    { name: 'scratch', like: 'hairline scratches', made: 'furrows', metres: 0.0042, stands: 0.00008, shades: 0.08, crisp: 7, ways: [[0.9, 0.3, 0.3], [-0.5, 0.8, 0.3]], crosses: 0.7, leans: 0.5, bends: 2.4, tints: [0, 0, 0.01], alone: 0.6, heeds: [{ of: 'worn', by: 1 }] },
  ],
} as const satisfies LayeredGrammar;
