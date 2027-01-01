/** @central What every green leaf is made of, from its midrib to its single cells. The same for a flower, a bush and a tree; the colour is that of the leaf it lies on. */
import type { Tissue } from '../tissue.wgsl.ts';

export const LEAF_TISSUE = [
  { name: 'cloud', like: 'patches where a leaf had more sun or less', made: 'mottles', share: 0.34, stands: 0.02, shades: 0.22, tints: [0.08, 0, -0.06] },
  { name: 'midrib', like: 'the pale rib a leaf is folded along', made: 'rib', share: 0.045, stands: 0.2, shades: 0.55, tints: [0.25, 0.1, 0.05] },
  { name: 'vein', like: 'side veins that arch toward the tip, with the leaf puffed up between them', made: 'branches', share: 0.105, crisp: 7, leans: 0.75, curls: 0.5, stands: -0.055, shades: 0.38, tints: [0.2, 0.06, 0] },
  { name: 'veinlet', like: 'thin veins from one side vein to the next', made: 'branches', share: 0.027, crisp: 4, leans: -0.8, curls: 0.3, stands: -0.02, shades: 0.14, tints: [0.05, 0.02, 0], heeds: [{ of: 1, by: -0.6 }] },
  { name: 'mesh', like: 'the fine net one sees in a leaf held against the sun', made: 'net', metres: 0.0024, longer: 1.2, stands: -0.04, shades: 0.17, tints: [0.05, 0.02, -0.02], heeds: [{ of: 1, by: -0.4 }, { of: 2, by: -0.5 }] },
  { name: 'cell', like: 'the waxy cells of its skin', made: 'domes', metres: 0.0006, longer: 1.3, stands: 0.06, shades: 0.08, tints: [0, 0.02, 0], heeds: [{ of: 1, by: -0.5 }] },
] as const satisfies Tissue;
