/** @central What a blade of grass is made of, from its ropes to its threads of cells. */
import type { MaterialGrammar } from '../material-grammar.wgsl.ts';

export const BLADE_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'ply', like: 'the soft ropes that run up a leaf of grass on both sides of its keel', made: 'strands', metres: 0.0042, stands: 0.00022, shades: 0.06, crisp: 1, branches: 0, curls: 0 },
    { name: 'vein', like: 'the pale veins in a leaf held against the sun', made: 'strands', metres: 0.0014, stands: 0.00006, shades: 0.09, crisp: 2, branches: 0, curls: 0 },
    { name: 'cell', like: 'the threads of cells that run between two veins', made: 'strands', metres: 0.00036, stands: 0.00001, shades: 0.06, crisp: 1, branches: 0, curls: 0 },
  ],
} as const satisfies MaterialGrammar;
