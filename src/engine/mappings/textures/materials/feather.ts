/** @central What a great white feather is made of, from the vane to the grain on its finest combs. */
import type { MaterialGrammar } from '../material-grammar.wgsl.ts';

export const FEATHER_GRAMMAR = {
  wanders: { metres: 2.4, by: 0.16 },
  bands: [
    { name: 'vane', like: 'soft white feathers lying over each other', made: 'strands', metres: 0.85, stands: 0.05, shades: 0.06, crisp: 1, branches: 0, curls: 0 },
    { name: 'lock', like: 'barbs that cling together and part in slits', made: 'strands', metres: 0.17, stands: 0.013, shades: 0.05, crisp: 1, branches: 0.62, curls: 0.25 },
    { name: 'barb', like: 'the bright shafts of a white down feather', made: 'strands', metres: 0.034, stands: 0.007, shades: 0.09, crisp: 2, branches: 0, curls: 0 },
    { name: 'barbule', like: 'the bent combs along a barb', made: 'strands', metres: 0.005, stands: 0.001, shades: 0.1, crisp: 3, branches: 0.85, curls: 0.35 },
    { name: 'grain', like: 'the finest grain along those combs', made: 'creases', metres: 0.0011, stands: 0.00012, shades: 0.08 },
  ],
} as const satisfies MaterialGrammar;
