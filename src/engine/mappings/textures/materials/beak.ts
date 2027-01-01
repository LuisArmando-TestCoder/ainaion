/** @central The horn of a great beak. Its frame runs along z from the brow to the hook, with x to the side and y up, so the growth lines lie round it and the fibres of the horn run down to the point. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const BEAK_GRAMMAR = {
  wanders: { metres: 1.3, by: 0.05 },
  bands: [
    { name: 'cloud', like: 'milky and amber clouds deep in old horn', made: 'creases', metres: 0.62, stands: 0, shades: 0.05, tints: [0.03, 0.12, 0.3] },
    { name: 'growth', like: 'the yearly lines that lie round the beak of an old eagle', made: 'furrows', metres: 0.47, stands: 0.007, shades: 0.1, crisp: 9, ways: [[0.06, 0.3, 0.95], [0.3, 0.2, 0.93]], crosses: 0, leans: 0.88, bends: 0.9, tints: [0.01, 0.05, 0.1], heeds: [{ of: 1, by: -1.2 }] },
    { name: 'rib', like: 'low ropes of horn that run to the hook', made: 'strands', metres: 0.15, stands: 0.0022, shades: 0.03, crisp: 1, branches: 0, curls: 0, tints: [0, 0.01, 0.03] },
    { name: 'sheet', like: 'thin sheets of horn that lift at their edges', made: 'furrows', metres: 0.085, stands: 0.0011, shades: 0.045, crisp: 5, ways: [[0.1, 0.35, 0.92], [0.5, 0.2, 0.84]], crosses: 0, leans: 0.84, bends: 1.9, tints: [0, 0.015, 0.03], heeds: [{ of: 2, by: -2.5 }, { of: 3, by: 1.5 }] },
    { name: 'fibre', like: 'the pale fibres inside a polished horn', made: 'strands', metres: 0.014, stands: 0.00012, shades: 0.045, crisp: 1, branches: 0.03, curls: 0, tints: [0, 0.015, 0.04], heeds: [{ of: 1, by: 0.8 }, { of: 4, by: 1.4 }] },
    { name: 'pore', like: 'chalky specks where the polish has worn off', made: 'creases', metres: 0.007, stands: 0.00022, shades: 0.07, tints: [0, 0.01, 0.02], heeds: [{ of: 2, by: -1.5 }, { of: 4, by: -2 }] },
    { name: 'scratch', like: 'hairline scratches of a beak that is whetted on rock', made: 'furrows', metres: 0.0042, stands: 0.00008, shades: 0.06, crisp: 7, ways: [[0.9, 0.3, 0.3], [-0.5, 0.8, 0.3]], crosses: 0.7, leans: 0.5, bends: 2.4, tints: [0, 0, 0.01] },
  ],
} as const satisfies LayeredGrammar;
