/** @central What snow is made of where it lies as ground, from the crust the wind has pressed to the single crystal. It stays soft: no size stands high and none is dark, so a field of it keeps its one quiet face and only tells at the feet that it is snow. Where it is `cold` the wind has packed it into a crust, and where it is `damp` its crystals have melted into coarse grains. Every size divides SOIL_WRAPS. */
import type { FractalGrammar } from '../fractal.wgsl.ts';

export const SNOW_GRAMMAR = {
  spares: { pixel: 0.006, most: 3 },
  wanders: { metres: 1, by: 0 },
  raised: true,
  hears: ['damp', 'cold'],
  bands: [
    { name: 'drift', like: 'the low waves that wind leaves in snow', made: 'creases', metres: 1.2, stands: 0.022, shades: 0.05, tints: [-0.02, 0, 0.02] },
    { name: 'crust', like: 'the thin crust that broke and froze again', made: 'creases', metres: 0.16, stands: 0.004, shades: 0.05, tints: [-0.015, 0, 0.015], heeds: [{ of: 1, by: 0.6 }, { of: 'cold', by: 0.3 }] },
    { name: 'clump', like: 'loose snow that rolled into small clumps', made: 'lumps', metres: 0.05, stands: 0.0055, shades: 0.1, rare: 0.1, worn: 1.3, follows: 0.25, tints: [-0.02, 0, 0.03], heeds: [{ of: 1, by: -0.8 }] },
    { name: 'grain', like: 'grains of old snow', made: 'lumps', metres: 0.0125, stands: 0.0018, shades: 0.12, rare: 0, worn: 1, tints: [-0.01, 0, 0.02], heeds: [{ of: 'damp', by: 0.5 }] },
    { name: 'crystal', like: 'single crystals that still hold their points', made: 'lumps', metres: 0.003125, stands: 0.0006, shades: 0.16, rare: 0, worn: 0.7, tints: [0, 0, 0.02], heeds: [{ of: 'damp', by: -0.5 }] },
  ],
} as const satisfies FractalGrammar;
