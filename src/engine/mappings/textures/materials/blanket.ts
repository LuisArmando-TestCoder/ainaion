/** @central What a heavy blanket of hand-spun wool is made of: a serape, a poncho, a horse blanket. `BLANKET_GRAMMAR` is the cloth itself: thick cords that run the whole length of the loom, the picks that bind them across, the twist of each yarn and the hair that has worked loose. Its frame is that of every weave: z along the warp, x across it and y out of the cloth, in metres. `NAP_PELT` is what a brush has raised from it: locks of wool that stand up from the skin of the cloth and cling together, on a stripe of thick yarn long and shaggy, on a thin one hardly there. Both hear how `damp`, how `worn`, which mats the nap, and how `aged`. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';
import type { Pelt } from '../pelt.wgsl.ts';

const HEARS = ['damp', 'worn', 'aged'] as const;

export const BLANKET_GRAMMAR = {
  wanders: { metres: 0.16, by: 0.0022 },
  hears: HEARS,
  bands: [
    { name: 'faded', like: 'a blanket that lay folded in the sun', made: 'creases', metres: 0.31, stands: 0.002, shades: 0.13, tints: [0.03, 0, -0.03], heeds: [{ of: 'aged', by: 1.2 }] },
    { name: 'felted', like: 'wool that years on a shoulder have felted in patches', made: 'creases', metres: 0.052, stands: 0.0016, shades: 0.16, tints: [0.01, 0, -0.01], heeds: [{ of: 'worn', by: 1 }] },
    { name: 'cord', like: 'thick cords that run down the whole blanket', made: 'strands', metres: 0.0068, stands: 0.0013, shades: 0.34, crisp: 1, branches: 0, curls: 0, tints: [0.02, 0, -0.01], heeds: [{ of: 1, by: 0.5 }] },
    { name: 'pick', like: 'the weft beaten down hard between the cords', made: 'strands', metres: 0.0047, stands: 0.0006, shades: 0.15, crisp: 1, branches: Math.PI / 2, curls: 0, tints: [0.01, 0, 0.01], alone: 0.8, heeds: [{ of: 1, by: -1.1 }] },
    { name: 'slub', like: 'hand-spun yarn, thicker in places', made: 'plates', metres: 0.0062, longer: 6, cut: 0.5, stands: 0.0006, shades: 0.3, tints: [0.05, 0, -0.03] },
    { name: 'hair', like: 'hair that stands off the yarn', made: 'plates', metres: 0.0013, longer: 9, cut: 0.5, stands: 0.00022, shades: 0.36, tints: [0.03, 0.01, -0.01], heeds: [{ of: 3, by: 0.5 }, { of: 'worn', by: 0.4 }] },
    { name: 'fibre', like: 'the crimp of a fibre of wool', made: 'creases', metres: 0.0005, stands: 0.00006, shades: 0.2, tints: [0, 0, 0] },
  ],
} as const satisfies LayeredGrammar;

export const NAP_PELT = {
  stands: 0.6,
  seed: 611,
  combed: [0.16, 0, 1],
  hears: HEARS,
  layers: [
    { name: 'lock', like: 'locks of a shaggy blanket that lie over each other', metres: 0.026, longer: 2.2, shortest: 0.35, narrows: 1.5, rounds: 0.5, draws: 0.4, parts: 0.4, ragged: 0.5, shades: 0.3, tints: [0.05, 0.02, -0.03], heeds: [{ of: 'worn', by: 0.5 }] },
    { name: 'tuft', like: 'tufts of wool that cling together at their tips', metres: 0.0092, longer: 3.4, shortest: 0.45, narrows: 1.6, rounds: 0.5, draws: 0.45, parts: 0.3, ragged: 0.4, shades: 0.34, tints: [0.05, 0.02, -0.03], heeds: [{ of: 'damp', by: 0.6 }] },
    { name: 'strand', like: 'a few hairs that hold together', metres: 0.003, longer: 7, shortest: 0.5, narrows: 1.6, rounds: 0.5, draws: 0.3, parts: 0.2, ragged: 0.2, shades: 0.28, tints: [0.05, 0.03, -0.02], heeds: [{ of: 1, by: -0.3 }] },
    { name: 'hair', like: 'single hairs of wool against the light', metres: 0.0009, longer: 12, shortest: 0.6, narrows: 2, rounds: 0.4, draws: 0, parts: 0, ragged: 0, shades: 0.26, tints: [0.04, 0.02, -0.01], heeds: [{ of: 1, by: 0.3 }] },
  ],
} as const satisfies Pelt;
