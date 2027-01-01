/** @central The moss that lives on wood, from a cushion as big as a fist to the leaflets on one of its shoots. Light reaches the crests of every layer and not its hollows, so each tip is yellower than what it stands on. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const MOSS_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'cushion', like: 'round cushions of moss that crowd each other on a wet trunk', made: 'creases', metres: 0.085, stands: 0.03, shades: 0.85, tints: [0.12, 0.05, -0.05] },
    { name: 'tuft', like: 'the tufts a cushion is made of', made: 'creases', metres: 0.023, stands: 0.0075, shades: 0.75, tints: [0.16, 0.06, -0.06], heeds: [{ of: 1, by: 0.5 }] },
    { name: 'shoot', like: 'single shoots, each a small green star', made: 'creases', metres: 0.0062, stands: 0.0022, shades: 0.7, tints: [0.2, 0.08, -0.08], heeds: [{ of: 1, by: 0.6 }] },
    { name: 'leaflet', like: 'the pointed leaflets of one shoot', made: 'plates', metres: 0.0015, longer: 2.5, cut: 0.3, stands: 0.0004, shades: 0.45, tints: [0.1, 0.05, 0], heeds: [{ of: 1, by: 0.6 }] },
  ],
} as const satisfies LayeredGrammar;
