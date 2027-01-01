/** @central Sawn and hewn wood, from the flames of a whole plank to the pores in one fibre, for floors, beams, doors and furniture. Its frame is the tree: z along the grain, x and y from the pith (`cutFrom` in sawn.wgsl.ts puts it there), all in metres. It hears how `damp` the wood is, how much hands and feet have `worn` it and how `aged` it is: sun and years wash out the soft wood, so the rings stand up and splits open, while feet polish the marks of the saw away. With nobody saying anything it is clean planed wood. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const TIMBER_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'flitch', like: 'the slow change from heartwood to sapwood along an oak plank', made: 'plates', metres: 0.13, longer: 7, cut: 0.9, stands: 0.0004, shades: 0.3, tints: [0, 0.03, 0.07], heeds: [{ of: 'aged', by: 0.4 }] },
    { name: 'split', like: 'dry splits in an old barn beam, each open from the bark toward the heart', made: 'checks', metres: 0.05, out: 0.09, longer: 14, cut: 0.03, stands: 0.0022, shades: 0.7, tints: [-0.04, 0, 0.02], alone: 0.06, heeds: [{ of: 'aged', by: 0.9 }, { of: 'damp', by: -0.3 }] },
    { name: 'saw', like: 'the faint ribs a saw leaves across a plank', made: 'furrows', metres: 0.012, stands: 0.00012, shades: 0.05, crisp: 2, ways: [[0.1, 0, 1], [0, 0.1, 1]], crosses: 0, leans: 0.5, bends: 0.25, tints: [0, 0, 0], alone: 0.6, heeds: [{ of: 'worn', by: -1 }, { of: 'aged', by: -0.5 }] },
    { name: 'year', like: 'the rings of a slow mountain spruce, dark where each summer ended', made: 'rings', metres: 0.0058, tapers: 0.02, bends: 0.012, knots: 0.48, stands: 0.00022, shades: -0.62, tints: [0.12, 0, -0.09], heeds: [{ of: 'aged', by: 0.7 }, { of: 'worn', by: 0.5 }] },
    { name: 'fibre', like: 'the silky fibres of split wood', made: 'plates', metres: 0.0026, longer: 24, cut: 0.5, stands: 0.00008, shades: 0.26, tints: [0.01, 0, -0.02], heeds: [{ of: 1, by: -0.5 }, { of: 'aged', by: 0.9 }, { of: 'worn', by: -0.5 }] },
    { name: 'pore', like: 'the open pores one sees on a planed face with a lens', made: 'plates', metres: 0.0008, longer: 9, cut: 0.25, stands: 0.00003, shades: 0.2, tints: [0, 0, 0], heeds: [{ of: 2, by: -0.6 }, { of: 1, by: 0.5 }] },
  ],
} as const satisfies LayeredGrammar;
