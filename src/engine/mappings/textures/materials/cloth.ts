/** @central What cloth is made of. `WEAVE_GRAMMAR` is a fabric on a loom: threads along z, threads along x that dip under them, and the twist and fuzz of each. `STRETCHED_GRAMMAR` is the same fabric pulled tight over a wall or a frame, without a rumple in it. `PILE_GRAMMAR` stands up from its ground: velvet, plush and the tufts of a carpet, in patches a hand has brushed one way or the other. Their frame has z along the warp, x across it and y out of the cloth, in metres; whoever wants a finer or a coarser fabric scales the spot and the threads it hands over. Both hear how `damp`, how `worn`, which mats the pile and fuzzes the thread, and how `aged`, which fades it in patches. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

const HEARS = ['damp', 'worn', 'aged'] as const;

export const WEAVE_GRAMMAR = {
  wanders: { metres: 0.2, by: 0.0012 },
  hears: HEARS,
  bands: [
    { name: 'faded', like: 'cloth that was folded in the sun', made: 'creases', metres: 0.34, stands: 0.003, shades: 0.1, tints: [0.02, 0, -0.02], heeds: [{ of: 'aged', by: 1.4 }] },
    { name: 'rumple', like: 'the soft rumples of linen', made: 'furrows', metres: 0.085, stands: 0.0032, shades: 0.05, crisp: 1, ways: [[0.8, 0.1, 0.5], [0.3, 0.1, 0.9]], crosses: 0.5, leans: 0.5, bends: 1.6, tints: [0, 0, 0], heeds: [{ of: 1, by: 0.8 }] },
    { name: 'slub', like: 'threads that were spun thicker in places', made: 'plates', metres: 0.011, longer: 9, cut: 0.5, stands: 0.0003, shades: 0.16, tints: [0.02, 0, -0.01] },
    { name: 'warp', like: 'the threads that were stretched on the loom', made: 'strands', metres: 0.0027, stands: 0.0006, shades: 0.24, crisp: 1, branches: 0, curls: 0, tints: [0.02, 0, 0], heeds: [{ of: 1, by: 0.5 }] },
    { name: 'weft', like: 'the threads the shuttle laid across, under one and over one', made: 'strands', metres: 0.0027, stands: 0.0006, shades: 0.3, crisp: 1, branches: Math.PI / 2, curls: 0, tints: [0, 0, 0.02], heeds: [{ of: 1, by: -1.3 }] },
    { name: 'fuzz', like: 'loose fibres of wool on a thread', made: 'creases', metres: 0.0009, stands: 0.00012, shades: 0.22, tints: [0, 0, 0], heeds: [{ of: 'worn', by: 0.8 }] },
  ],
} as const satisfies LayeredGrammar;

export const PILE_GRAMMAR = {
  wanders: { metres: 0.3, by: 0.004 },
  hears: HEARS,
  bands: [
    { name: 'faded', like: 'a carpet that had the sun on one half of it', made: 'creases', metres: 1.3, stands: 0, shades: 0.16, tints: [0.03, 0, -0.02], heeds: [{ of: 'aged', by: 0.8 }] },
    { name: 'brushed', like: 'velvet that a hand has stroked against the grain', made: 'creases', metres: 0.23, stands: 0.003, shades: 0.24, tints: [0.03, 0, -0.02], heeds: [{ of: 1, by: 1.5 }, { of: 'worn', by: 0.6 }] },
    { name: 'row', like: 'the rows a carpet was knotted in', made: 'strands', metres: 0.0066, stands: 0.0011, shades: 0.3, crisp: 1, branches: 0, curls: 0, tints: [0.02, 0, 0], heeds: [{ of: 'worn', by: -0.3 }] },
    { name: 'knot', like: 'one knot beside the other', made: 'strands', metres: 0.0052, stands: 0.0009, shades: 0.26, crisp: 1, branches: Math.PI / 2, curls: 0, tints: [0.02, 0, 0], alone: 0.9, heeds: [{ of: 1, by: 0.8 }, { of: 'worn', by: -0.3 }] },
    { name: 'tuft', like: 'tufts that lean on each other', made: 'creases', metres: 0.0031, stands: 0.0008, shades: 0.4, tints: [0.03, 0, 0], heeds: [{ of: 1, by: 0.6 }, { of: 2, by: 0.6 }] },
    { name: 'hair', like: 'the cut ends of its wool', made: 'plates', metres: 0.0007, longer: 3.5, cut: 0.5, stands: 0.00018, shades: 0.4, tints: [0.03, 0.01, 0], heeds: [{ of: 1, by: 0.6 }, { of: 'damp', by: -0.4 }] },
  ],
} as const satisfies LayeredGrammar;

export const STRETCHED_GRAMMAR = { ...WEAVE_GRAMMAR, bands: WEAVE_GRAMMAR.bands.filter(({ name }) => name !== 'rumple') } as const satisfies LayeredGrammar;
