/** @central What the shelf of a bracket fungus is made of, in metres, y upright. Its zones run with its rim and are laid by whoever knows how far out a spot is; these layers lie over them. It hears how far a spot is `under` the shelf, where the skin ends and the pores begin, and how `aged` it is: a shelf grows at its rim, so what lies by the trunk is oldest and cracks. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const SHELF_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['under', 'aged'],
  bands: [
    { name: 'swell', like: 'dull and lively stretches of one shelf', made: 'creases', metres: 0.07, stands: 0.002, shades: 0.35, tints: [0.05, 0, -0.05] },
    { name: 'wart', like: 'bumps of a crust that grew in dry and wet weeks', made: 'lumps', metres: 0.016, stands: 0.0022, shades: 0.4, rare: 0, worn: 1, tints: [0.04, 0, -0.03], heeds: [{ of: 1, by: 0.6 }, { of: 'under', by: -0.9 }] },
    { name: 'crack', like: 'cracks in an old crust', made: 'cracks', metres: 0.022, stands: 0.0012, shades: 0.6, wide: 0.1, tints: [0, 0, 0], alone: 0.15, heeds: [{ of: 'aged', by: 0.7 }, { of: 'under', by: -0.9 }] },
    { name: 'pore', like: 'the pores its spores fall from', made: 'lumps', metres: 0.0042, stands: -0.0009, shades: -0.5, rare: 0.2, worn: 0.8, tints: [0, 0, 0], alone: 0, heeds: [{ of: 'under', by: 1 }] },
    { name: 'down', like: 'the fine down of a young cap', made: 'lumps', metres: 0.0022, stands: 0.0004, shades: 0.3, rare: 0, worn: 0.8, tints: [0.05, 0.02, -0.02], heeds: [{ of: 'aged', by: -0.5 }] },
  ],
} as const satisfies LayeredGrammar;
