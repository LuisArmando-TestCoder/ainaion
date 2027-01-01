/** @central What earth is made of, from the damp patches of a field to the single grain. One rule repeats at four sizes, each a quarter of the one before: lumps lie in a heap, lighter and drier on their crowns, darker and damper between, and the smaller ones gather in the hollows of the larger. So a grain is a shade of its crumb, and a crumb of its clod. Pebbles lie where the clods are low, and are smoother than the earth round them. Every size divides SOIL_WRAPS, so the earth can be counted from near the lens anywhere on a planet. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const SOIL_WRAPS = 96;

export const SOIL_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'field', like: 'the damp and dry patches of a ploughed field', made: 'creases', metres: 1.6, stands: 0.02, shades: 0.3, tints: [0.02, 0, -0.03] },
    { name: 'clod', like: 'clods that a spade has turned over', made: 'lumps', metres: 0.2, stands: 0.05, shades: 0.5, rare: 0, tints: [0.04, 0.02, -0.02], heeds: [{ of: 1, by: 0.6 }] },
    { name: 'crumb', like: 'crumbs of earth that break off a clod', made: 'lumps', metres: 0.05, stands: 0.013, shades: 0.45, rare: 0, tints: [0.04, 0.02, -0.02], heeds: [{ of: 1, by: -0.7 }] },
    { name: 'pebble', like: 'small worn stones that the rain has washed out', made: 'lumps', metres: 0.025, stands: 0.018, shades: 0.9, rare: 0.64, tints: [-0.15, 0, 0.2], heeds: [{ of: 2, by: -0.8 }, { of: 3, by: 1.2 }] },
    { name: 'grain', like: 'the coarse grains that a crumb is baked from', made: 'lumps', metres: 0.0125, stands: 0.003, shades: 0.4, rare: 0, tints: [0.05, 0.02, -0.03], heeds: [{ of: 1, by: -2 }, { of: 2, by: -0.5 }] },
    { name: 'dust', like: 'the finest grains, seen with a lens', made: 'lumps', metres: 0.003125, stands: 0.0007, shades: 0.35, rare: 0, tints: [0.08, 0.03, -0.05], heeds: [{ of: 1, by: -0.4 }] },
  ],
} as const satisfies LayeredGrammar;
