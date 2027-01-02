/** @central What stone is made of, one list for each way it is met, in a building or in the open. `CUT_STONE_GRAMMAR` is a block a mason has dressed, `MARBLE_GRAMMAR` one that was polished, `RUBBLE_GRAMMAR` one that was only broken, `MORTAR_GRAMMAR` what lies between them, `SOOT_GRAMMAR` what a fire leaves on them. `BOULDER_GRAMMAR` and `SANDSTONE_GRAMMAR` are stone no hand has touched, silver granite and a bedded cliff: they break, chip and glitter as rubble does, since it is the same stone, so those layers are taken from it and only what time in one place has done to a rock is their own. The frame of worked stone has z along the bed of the stone, x across it and y out of the surface, in metres. Each hears how `damp`, `worn` and `aged` a spot is, and is right when all three are nought. `WORKED_STONE_PAINT` is how a place colours any of them, as shares of the colour the stone has by itself. Rock in the open has its own frame, y upright, in metres; a bedded one gives its course for y, `SANDSTONE_FLAT` times as high as it is, so its beds run where its ledges do and its pieces lie flat. Ledges, joints and broken faces wider than a hand are shape and not skin (mappings/geometry/forms/stone.ts). Whoever lays the stones says where a block ends; these lists know no joint. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const WORKED_STONE_PAINT = { damp: [0.5, 0.52, 0.52], aged: [0.86, 0.82, 0.72], moss: [0.17, 0.24, 0.08], salt: [1.5, 1.52, 1.5] } as const;

const HEARS = ['damp', 'worn', 'aged'] as const;
const STILL = { metres: 1, by: 0 } as const;

export const CUT_STONE_GRAMMAR = {
  wanders: STILL,
  hears: HEARS,
  bands: [
    { name: 'cloud', like: 'pale and rusty clouds in a block of limestone', made: 'creases', metres: 0.42, stands: 0.004, shades: 0.26, tints: [0.05, 0, -0.07], heeds: [{ of: 'aged', by: 0.5 }] },
    { name: 'bed', like: 'the beds a stone was laid down in, still seen on its face', made: 'furrows', metres: 0.11, stands: 0.0016, shades: 0.13, crisp: 2, ways: [[0.97, 0.1, 0.06], [0.9, 0.2, 0.3]], crosses: 0, leans: 0.7, bends: 0.7, tints: [0.03, 0, -0.03], heeds: [{ of: 1, by: 0.5 }] },
    { name: 'spall', like: 'shallow scars where frost has lifted a flake off', made: 'lumps', metres: 0.075, stands: -0.007, shades: -0.34, rare: 0.5, worn: 0.8, tints: [0, 0, 0], alone: 0.7, heeds: [{ of: 'aged', by: 0.8 }, { of: 'worn', by: -0.5 }] },
    { name: 'tooling', like: 'the slanting strokes of the mason\'s chisel', made: 'furrows', metres: 0.021, stands: 0.0014, shades: 0.24, crisp: 3, ways: [[0.8, 0.1, 0.6], [0.5, 0.1, -0.86]], crosses: 0.2, leans: 0.62, bends: 0.55, tints: [0, 0, 0], alone: 0.8, heeds: [{ of: 3, by: 0.8 }, { of: 1, by: 2 }, { of: 'worn', by: -0.8 }] },
    { name: 'pit', like: 'the small holes of shells that have weathered out', made: 'lumps', metres: 0.016, stands: -0.003, shades: -0.6, rare: 0.66, worn: 0.8, tints: [0, 0, 0], alone: 0.6, heeds: [{ of: 2, by: -1 }, { of: 4, by: 2 }, { of: 'damp', by: -0.3 }] },
    { name: 'grain', like: 'the sand a stone is made of', made: 'lumps', metres: 0.0034, stands: 0.0006, shades: 0.3, rare: 0, worn: 0.7, tints: [0.08, 0.02, -0.06], heeds: [{ of: 1, by: -0.6 }, { of: 'worn', by: -0.4 }] },
  ],
} as const satisfies LayeredGrammar;

export const MARBLE_GRAMMAR = {
  wanders: STILL,
  hears: HEARS,
  bands: [
    { name: 'cloud', like: 'grey weather deep inside a slab of Carrara', made: 'creases', metres: 0.55, stands: 0, shades: 0.2, tints: [-0.02, 0, 0.03] },
    { name: 'vein', like: 'the long veins that run through a whole slab', made: 'furrows', metres: 0.5, stands: 0, shades: 0.38, crisp: 26, ways: [[0.75, 0.35, 0.55], [0.3, 0.5, -0.8]], crosses: 0.35, leans: 0.42, bends: 1.7, tints: [-0.06, 0.02, 0.1], alone: 0.8, heeds: [{ of: 1, by: -2.4 }] },
    { name: 'feather', like: 'thin veins that feather off a thick one', made: 'furrows', metres: 0.16, stands: 0, shades: 0.26, crisp: 20, ways: [[0.6, 0.5, 0.6], [0.8, 0.3, -0.5]], crosses: 0.6, leans: 0.5, bends: 2.2, tints: [-0.04, 0.01, 0.06], alone: 0.45, heeds: [{ of: 2, by: -2.4 }] },
    { name: 'dull', like: 'the dull path that feet have left in a polish', made: 'creases', metres: 0.06, stands: 0.0006, shades: 0.1, tints: [0.02, 0, -0.03], alone: 0.25, heeds: [{ of: 'worn', by: 1 }] },
    { name: 'scuff', like: 'hairline scratches from grit under a shoe', made: 'furrows', metres: 0.013, stands: 0.00006, shades: 0.1, crisp: 14, ways: [[0.7, 0.1, 0.7], [-0.4, 0.1, 0.9]], crosses: 0.7, leans: 0.5, bends: 1.3, tints: [0, 0, 0], alone: 0.3, heeds: [{ of: 'worn', by: 1.2 }] },
    { name: 'crystal', like: 'the sugar of its crystals', made: 'lumps', metres: 0.0021, stands: 0.00008, shades: 0.14, rare: 0, worn: 0.8, tints: [0, 0, 0.02], heeds: [{ of: 3, by: 0.8 }] },
  ],
} as const satisfies LayeredGrammar;

export const RUBBLE_GRAMMAR = {
  wanders: STILL,
  hears: HEARS,
  bands: [
    { name: 'mass', like: 'light and dark stretches of one rock face', made: 'creases', metres: 1.1, stands: 0.03, shades: 0.32, tints: [0.04, 0, -0.05] },
    { name: 'break', like: 'the flat faces a hammer leaves in a rough stone', made: 'lumps', metres: 0.34, stands: 0.07, shades: 0.5, rare: 0, worn: 1.2, tints: [0.03, 0, -0.04], heeds: [{ of: 1, by: 0.5 }, { of: 'worn', by: -0.5 }] },
    { name: 'seam', like: 'the seams along which it will split next', made: 'cracks', metres: 0.24, stands: 0.008, shades: 0.5, wide: 0.13, tints: [0, 0, 0], alone: 0.6, heeds: [{ of: 2, by: -0.8 }, { of: 'aged', by: 0.5 }] },
    { name: 'chip', like: 'splinters and ledges on a broken face', made: 'lumps', metres: 0.055, stands: 0.011, shades: 0.4, rare: 0, worn: 1.3, tints: [0.04, 0, -0.03], heeds: [{ of: 2, by: 0.6 }, { of: 'worn', by: -0.7 }] },
    { name: 'grit', like: 'coarse crystals in granite', made: 'lumps', metres: 0.0095, stands: 0.0018, shades: 0.42, rare: 0, worn: 0.9, tints: [0.1, 0.02, -0.06], heeds: [{ of: 1, by: -0.4 }] },
    { name: 'dust', like: 'the glitter of the finest grains', made: 'lumps', metres: 0.0023, stands: 0.0004, shades: 0.34, rare: 0, worn: 0.7, tints: [0.04, 0.02, 0], heeds: [{ of: 'damp', by: -0.5 }] },
  ],
} as const satisfies LayeredGrammar;

const [, BREAK, SEAM, CHIP, GRIT, DUST] = RUBBLE_GRAMMAR.bands;

export const BOULDER_GRAMMAR = {
  wanders: STILL,
  hears: RUBBLE_GRAMMAR.hears,
  bands: [
    { name: 'weather', like: 'pale and dark stretches where rain has washed one side', made: 'creases', metres: 0.9, stands: 0.006, shades: 0.3, tints: [0.03, 0.01, -0.03] },
    { name: 'skin', like: 'the rind a stone grows, lifting off in flat scales', made: 'creases', metres: 0.17, stands: 0.007, shades: 0.3, tints: [0.05, 0.01, -0.05], heeds: [{ of: 1, by: 0.5 }, { of: 'aged', by: 0.4 }] },
    SEAM, CHIP, GRIT, DUST,
  ],
} as const satisfies LayeredGrammar;

export const SANDSTONE_FLAT = 1.7;

export const SANDSTONE_GRAMMAR = {
  wanders: STILL,
  hears: RUBBLE_GRAMMAR.hears,
  bands: [
    { name: 'weather', like: 'rusty and bleached stretches of one cliff', made: 'creases', metres: 1.5, stands: 0.008, shades: 0.28, tints: [0.07, 0, -0.09] },
    { name: 'lamina', like: 'the thin sheets the sand was blown down in', made: 'furrows', metres: 0.26, stands: 0.007, shades: 0.24, crisp: 2, ways: [[0.06, 1, 0.04], [0.24, 1, -0.16]], crosses: 0.6, leans: 0.75, bends: 1.4, tints: [0.05, 0, -0.06], alone: 0.35, heeds: [{ of: 1, by: 2 }] },
    BREAK, SEAM, CHIP, GRIT, DUST,
  ],
} as const satisfies LayeredGrammar;

export const MORTAR_GRAMMAR = {
  wanders: STILL,
  hears: HEARS,
  bands: [
    { name: 'patch', like: 'mortar that was mended in another year', made: 'creases', metres: 0.36, stands: 0.002, shades: 0.24, tints: [0.03, 0, -0.04] },
    { name: 'lost', like: 'hollows where mortar has crumbled out', made: 'lumps', metres: 0.05, stands: -0.008, shades: -0.5, rare: 0.35, worn: 1, tints: [0, 0, 0], alone: 0.7, heeds: [{ of: 1, by: -0.6 }, { of: 'aged', by: 0.8 }] },
    { name: 'pebble', like: 'small stones of the lime that was not sifted', made: 'lumps', metres: 0.011, stands: 0.0024, shades: 0.4, rare: 0.2, worn: 0.8, tints: [0.05, 0, -0.04], heeds: [{ of: 1, by: -0.5 }] },
    { name: 'sand', like: 'sharp sand', made: 'lumps', metres: 0.0026, stands: 0.0006, shades: 0.36, rare: 0, worn: 0.8, tints: [0.06, 0.02, -0.04], heeds: [{ of: 1, by: -0.5 }, { of: 'damp', by: -0.3 }] },
  ],
} as const satisfies LayeredGrammar;

export const SOOT_GRAMMAR = {
  wanders: STILL,
  hears: HEARS,
  bands: [
    { name: 'lick', like: 'the long shapes flames leave on a wall', made: 'creases', metres: 0.32, stands: 0, shades: 0.6, tints: [0.1, 0, -0.06] },
    { name: 'flake', like: 'soot that curls off in flakes', made: 'lumps', metres: 0.021, stands: 0.002, shades: 0.5, rare: 0.2, worn: 1.2, tints: [0.04, 0, -0.02], heeds: [{ of: 1, by: -0.8 }, { of: 'aged', by: 0.6 }] },
    { name: 'velvet', like: 'the black velvet of fresh soot', made: 'lumps', metres: 0.0024, stands: 0.0007, shades: 0.4, rare: 0, worn: 0.7, tints: [0, 0, 0] },
  ],
} as const satisfies LayeredGrammar;
