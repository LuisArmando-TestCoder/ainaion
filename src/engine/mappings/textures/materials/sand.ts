/** @central What dune sand shows once the lens is down on it: soft patches, coarse grains that the wind has left lying, and under them the fine ones. Its ripples and the prints in it are shapes of the land and not of the material, so they are not here. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const SAND_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'patch', like: 'places where the wind has sorted the sand finer or coarser', made: 'creases', metres: 0.1, stands: 0.0016, shades: 0.05, tints: [0, 0, -0.01] },
    { name: 'coarse', like: 'coarse grains left lying on the crust', made: 'lumps', metres: 0.003125, stands: 0.0012, shades: 0.9, rare: 0.7, tints: [0.02, 0, 0.06], heeds: [{ of: 1, by: 0.8 }] },
    { name: 'grain', like: 'grains of quartz and amber', made: 'lumps', metres: 0.00078125, stands: 0.00014, shades: 0.6, rare: 0, tints: [0.12, 0, -0.12], heeds: [{ of: 1, by: -0.5 }] },
  ],
} as const satisfies LayeredGrammar;
