/** @central What every petal is made of, from the soft folds of its silk to the velvet of its cells. The colour is that of the petal it lies on. */
import type { Tissue } from '../tissue.wgsl.ts';

export const PETAL_TISSUE = [
  { name: 'blush', like: 'paler and deeper clouds in one petal of a poppy', made: 'mottles', share: 0.4, stands: 0.06, shades: 0.12, tints: [0.03, -0.02, 0.03] },
  { name: 'fold', like: 'the broad soft pleats of a poppy just opened', made: 'fan', many: 7, crisp: 1, foot: 0.3, stands: 0.07, shades: 0.07, tints: [0, 0.02, 0.02] },
  { name: 'vein', like: 'veins that fork toward the rim of a cranesbill', made: 'fan', many: 22, crisp: 6, foot: 0.22, stands: 0.02, shades: -0.2, tints: [0.06, -0.08, 0.02], heeds: [{ of: 1, by: -0.5 }] },
  { name: 'silk', like: 'rows of long cells that shine like silk', made: 'net', metres: 0.0011, longer: 9, stands: -0.022, shades: -0.07, tints: [0.02, -0.03, 0], heeds: [{ of: 1, by: 0.5 }, { of: 2, by: 0.4 }] },
  { name: 'velvet', like: 'the pointed cells that make a pansy look like velvet', made: 'domes', metres: 0.00042, longer: 1.25, stands: 0.07, shades: 0.13, tints: [0.03, 0, 0.03], heeds: [{ of: 1, by: -0.6 }] },
] as const satisfies Tissue;
