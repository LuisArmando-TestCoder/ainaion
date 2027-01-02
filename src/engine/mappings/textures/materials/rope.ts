/** @central Laid rope of hemp, from its strands to a loose hair, for bridges, lashings, rails and rigging. Its frame is the rope, x and y round its heart and z along it, in rope lengths: a strand is always a hundredth wide, and `ropeSkin` in rope-skin.wgsl.ts scales a rope of any girth to that. Its threads run across the strands. It hears how `damp`, how `worn`, which mats its hair, and how `aged`, which breaks yarns and lifts them. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const ROPE_GRAMMAR = {
  wanders: { metres: 0.05, by: 0.0004 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'strand', like: 'three strands wound round each other, dark where they meet', made: 'strands', metres: 0.01, stands: 0.0017, shades: 0.62, crisp: 0.7, branches: 0, curls: 0, tints: [0.03, 0, -0.03] },
    { name: 'yarn', like: 'the yarns of one strand, laid the other way so the rope does not unwind', made: 'plates', metres: 0.0019, longer: 9, cut: 0.4, stands: 0.00022, shades: 0.42, tints: [0.03, 0, -0.03], alone: 0.8, heeds: [{ of: 1, by: 0.5 }, { of: 'aged', by: 0.5 }, { of: 'worn', by: -0.4 }] },
    { name: 'fibre', like: 'the stiff fibres of hemp', made: 'plates', metres: 0.0005, longer: 14, cut: 0.4, stands: 0.00005, shades: 0.34, tints: [0.05, 0.02, -0.02], alone: 0.8, heeds: [{ of: 1, by: 0.5 }, { of: 'aged', by: 0.6 }] },
  ],
} as const satisfies LayeredGrammar;
