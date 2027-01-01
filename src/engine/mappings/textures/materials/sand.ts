/** @central What dune sand shows once the lens is down on it: soft patches, under them the fine grains, and lying on them the coarse ones that the wind could not carry, each a small worn stone of its own colour (`SAND_LITTER`). Its ripples and the prints in it are shapes of the land and not of the material, so they are not here. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';
import type { StrewnThings } from '../strewn.wgsl.ts';

export const SAND_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  raised: true,
  bands: [
    { name: 'patch', like: 'places where the wind has sorted the sand finer or coarser', made: 'creases', metres: 0.1, stands: 0.0016, shades: 0.05, tints: [0, 0, -0.01] },
    { name: 'grain', like: 'grains of quartz and amber', made: 'lumps', metres: 0.0015625, stands: 0.00017, shades: 0.42, rare: 0, worn: 0.6, tints: [0.12, 0, -0.12], heeds: [{ of: 1, by: -0.5 }] },
  ],
} as const satisfies LayeredGrammar;

export const SAND_LITTER = {
  salt: 1321,
  things: [
    { name: 'coarse', like: 'coarse grains left lying on the crust', metres: 0.0075, long: 0.16, wide: 0.13, stands: 0.1, share: 0.5, bends: 0, rough: 0.5, paints: [[0.72, 0.62, 0.55], [1.12, 1.12, 1.15]] },
    { name: 'larger', like: 'a dark or glassy grain here and there', metres: 0.02, long: 0.1, wide: 0.08, stands: 0.07, share: 0.25, bends: 0, rough: 0.6, paints: [[0.45, 0.42, 0.45], [1.05, 1, 0.95]] },
  ],
} as const satisfies StrewnThings;
