/** @central What a plastered wall is made of, from the clouds of its lime to its sand. Its frame has z along the wall, x up it and y out of it, in metres. It hears how `damp` a spot is, where stains spread, how `worn`, where hands have rubbed it smooth, and how `aged`, where it cracks; all three nought is a wall a good plasterer finished some years ago. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const PLASTER_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'cloud', like: 'lime that dried in clouds', made: 'creases', metres: 0.8, stands: 0.004, shades: 0.14, tints: [0.01, 0, -0.03], heeds: [{ of: 'damp', by: 1.2 }] },
    { name: 'craze', like: 'the hairline cracks of an old wall', made: 'cracks', metres: 0.34, stands: 0.0012, shades: 0.35, wide: 0.17, tints: [0, 0, 0], alone: 0.12, heeds: [{ of: 1, by: -0.5 }, { of: 'aged', by: 1 }] },
    { name: 'sweep', like: 'the wide sweeps of the trowel', made: 'furrows', metres: 0.19, stands: 0.0016, shades: 0.06, crisp: 2, ways: [[0.8, 0.1, 0.5], [0.5, 0.1, -0.8]], crosses: 0.6, leans: 0.75, bends: 1.3, tints: [0, 0, 0], heeds: [{ of: 2, by: 0.6 }, { of: 'worn', by: -0.6 }] },
    { name: 'pock', like: 'small pocks where a bubble burst', made: 'lumps', metres: 0.024, stands: -0.0013, shades: -0.3, rare: 0.74, worn: 0.8, tints: [0, 0, 0], heeds: [{ of: 1, by: -0.6 }] },
    { name: 'sand', like: 'the sand in the last coat', made: 'lumps', metres: 0.0032, stands: 0.0003, shades: 0.12, rare: 0, worn: 0.8, tints: [0.02, 0, -0.02], heeds: [{ of: 2, by: 0.6 }, { of: 'worn', by: -0.6 }] },
  ],
} as const satisfies LayeredGrammar;
