/** @central Clay that was turned on a wheel, glazed and fired: pots, tiles, cups, vases, and with no colour of its own also lacquer. Its frame has z round the pot, the way the wheel ran, x up it and y out of it, in metres. It hears how `damp`, how `worn`, which dulls the glaze, and how `aged`, which opens the net of fine cracks. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const POTTERY_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'pool', like: 'glaze that ran and pooled deeper in places', made: 'creases', metres: 0.13, stands: 0, shades: 0.24, tints: [0.04, 0, -0.05] },
    { name: 'crackle', like: 'the net of cracks in an old celadon', made: 'furrows', metres: 0.021, stands: 0.00003, shades: 0.3, crisp: 20, ways: [[0.9, 0.1, 0.4], [-0.4, 0.1, 0.9]], crosses: 1, leans: 0.5, bends: 0.9, tints: [0.03, 0, -0.06], alone: 0.3, heeds: [{ of: 1, by: 0.9 }, { of: 'aged', by: 1 }] },
    { name: 'ring', like: 'the rings a thumb leaves on the wheel', made: 'furrows', metres: 0.013, stands: 0.00022, shades: 0.04, crisp: 1, ways: [[1, 0, 0.02], [1, 0, 0]], crosses: 0, leans: 0.5, bends: 0.5, tints: [0.02, 0, -0.02], heeds: [{ of: 2, by: 0.8 }] },
    { name: 'speck', like: 'iron specks that burnt through the glaze', made: 'lumps', metres: 0.0068, stands: -0.00005, shades: -0.7, rare: 0.8, worn: 0.8, tints: [0.05, 0, -0.03] },
    { name: 'skin', like: 'the orange skin of a fired glaze', made: 'creases', metres: 0.0019, stands: 0.00002, shades: 0.06, tints: [0, 0, 0], heeds: [{ of: 'worn', by: 1.5 }] },
  ],
} as const satisfies LayeredGrammar;
