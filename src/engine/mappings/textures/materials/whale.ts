/** @central What a whale is made of: the pleats of its throat, its peeling skin and the rays of its fins. */
import type { LitGrammar, MaterialGrammar } from '../material-grammar.wgsl.ts';

export const WHALE_PLEAT_GRAMMAR = {
  wanders: { metres: 26, by: 0.7 },
  bands: [
    { name: 'pleat', like: 'the round ropes of a whale throat with a narrow deep cut between them', made: 'strands', metres: 1.55, stands: -0.17, shades: -0.55, crisp: 6, branches: 0, curls: 0 },
  ],
  light: { like: 'the pale lip beside every cut, and the lines of light on the glowing whale', metres: 1.55, aside: 0.17, crisp: 16 },
} as const satisfies LitGrammar;

export const WHALE_SKIN_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'bloom', like: 'the pale speckle that clouds the cheek of a humpback', made: 'creases', metres: 0.7, stands: 0.012, shades: 0.24 },
    { name: 'flake', like: 'old skin that peels off in ragged sheets', made: 'furrows', metres: 0.24, stands: 0.007, shades: 0.13, crisp: 1.4, ways: [[0.42, 0.6, 0.68], [0.7, -0.5, 0.5]], crosses: 0, leans: 0.86, bends: 2.2 },
    { name: 'pock', like: 'small bites in the peeling skin', made: 'creases', metres: 0.05, stands: 0.0028, shades: 0.12 },
    { name: 'grain', like: 'sand on wet skin', made: 'creases', metres: 0.007, stands: 0.0008, shades: 0.14 },
    { name: 'dust', like: 'the glint of the finest sand', made: 'creases', metres: 0.0015, stands: 0.00016, shades: 0.1 },
  ],
} as const satisfies MaterialGrammar;

export const WHALE_FIN_GRAMMAR = {
  wanders: { metres: 9, by: 0.3 },
  bands: [
    { name: 'ray', like: 'the rays that hold a fish fin open', made: 'strands', metres: 1.15, stands: 0.1, shades: 0.3, crisp: 4, branches: 0, curls: 0 },
    { name: 'split', like: 'each ray parting into thinner ones toward the edge', made: 'strands', metres: 0.24, stands: 0.018, shades: 0.16, crisp: 2, branches: 0.13, curls: 0.05 },
    { name: 'bead', like: 'the joints that lie like beads along a ray', made: 'creases', metres: 0.07, stands: 0.005, shades: 0.14 },
    { name: 'dash', like: 'shining scales combed along the web between two rays', made: 'strands', metres: 0.021, stands: 0.0018, shades: 0.16, crisp: 2, branches: 0.05, curls: 0 },
    { name: 'fleck', like: 'the single grains of that shine', made: 'creases', metres: 0.0045, stands: 0.0005, shades: 0.16 },
  ],
  light: { like: 'the shining web between two rays', metres: 1.15, aside: 0.5, crisp: 2 },
} as const satisfies LitGrammar;
