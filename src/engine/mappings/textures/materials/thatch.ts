/** @central The old grass that lies on the ground between living blades: last year's blades, bent and faded, and the short ends they break into. `THATCH_LITTER` is how each of them lies, its paint a share of the colour of the grass that dropped it, so the same litter is straw in a meadow, rust on sand and pale on snow. `THATCH` is how much of the ground the older, rotted grass below them hides: much in a meadow and little on sand, more where the ground lies low and dark; on sand it gathers in the `drifts` the wind leaves. */
import type { StrewnThings } from '../strewn.wgsl.ts';

export const THATCH = { onSoil: 0.62, onSand: 0.55, gathers: 0.5, soaks: 0.8, drifts: [{ metres: 0.8, by: -0.55 }, { metres: 0.16, by: -0.4 }] } as const;

export const THATCH_LITTER = {
  salt: 1341,
  things: [
    { name: 'rotting', like: 'old blades half rotted into the ground', metres: 0.064, long: 0.25, wide: 0.035, stands: 0.02, share: 0.9, bends: 1.6, paints: [[0.5, 0.46, 0.5], [0.9, 0.85, 0.9]] },
    { name: 'blade', like: 'a dry blade of last year, bent where it fell', metres: 0.16, long: 0.25, wide: 0.014, stands: 0.016, share: 0.85, bends: 3, paints: [[1.1, 1.05, 1.1], [1.9, 1.85, 1.9]] },
  ],
} as const satisfies StrewnThings;
