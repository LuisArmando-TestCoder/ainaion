/** @central Peeled willow woven round stakes: baskets, pots, chair seats. Its frame has z up along the stakes, x round the basket the way the withies run, and y out of the basket, in metres. It hears how `damp`, how `worn`, which polishes the withies, and how `aged`, which dries and splits them. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const WICKER_GRAMMAR = {
  wanders: { metres: 0.3, by: 0.005 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'batch', like: 'withies cut in another winter', made: 'creases', metres: 0.11, stands: 0.001, shades: 0.26, tints: [0.05, 0, -0.05] },
    { name: 'stake', like: 'the upright rods that the others bend round', made: 'strands', metres: 0.046, stands: 0.0038, shades: 0.2, crisp: 2, branches: 0, curls: 0, tints: [0.02, 0, -0.01] },
    { name: 'withy', like: 'willow rods lying close on each other in a basket', made: 'strands', metres: 0.0088, stands: 0.0036, shades: 0.62, crisp: 0.6, branches: Math.PI / 2, curls: 0, tints: [0.05, 0, -0.04], heeds: [{ of: 2, by: 0.5 }] },
    { name: 'split', like: 'dry splits along a rod', made: 'furrows', metres: 0.0029, stands: 0.0002, shades: 0.3, crisp: 6, ways: [[0.02, 0, 1], [0.05, 0, 1]], crosses: 0, leans: 0.5, bends: 0.5, tints: [0.03, 0, -0.03], alone: 0.5, heeds: [{ of: 'aged', by: 0.8 }, { of: 'worn', by: -0.4 }] },
    { name: 'fibre', like: 'the silky skin under willow bark', made: 'furrows', metres: 0.0007, stands: 0.00003, shades: 0.16, crisp: 2, ways: [[0.03, 0, 1], [0.01, 0, 1]], crosses: 0, leans: 0.5, bends: 0.6, tints: [0.01, 0, -0.01] },
  ],
} as const satisfies LayeredGrammar;
