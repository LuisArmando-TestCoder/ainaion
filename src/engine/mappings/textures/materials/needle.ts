/** @central What narrow leaves are made of: needles, blades and straps, whose veins run side by side from foot to tip and never branch. */
import type { Tissue } from '../tissue.wgsl.ts';

export const NEEDLE_TISSUE = [
  { name: 'cloud', like: 'a blade that is paler where it was young', made: 'mottles', share: 0.3, stands: 0.01, shades: 0.18, tints: [0.08, 0.02, -0.04] },
  { name: 'keel', like: 'the keel along the back of a needle', made: 'rib', share: 0.03, stands: 0.16, shades: 0.4, tints: [0.16, 0.08, 0.04] },
  { name: 'vein', like: 'the straight veins of an iris', made: 'fan', many: 9, crisp: 3, foot: 0.55, stands: 0.05, shades: 0.2, tints: [0.08, 0.03, 0] },
  { name: 'cell', like: 'rows of long waxy cells', made: 'domes', metres: 0.0006, longer: 3, stands: 0.06, shades: 0.1, tints: [0, 0.02, 0], heeds: [{ of: 1, by: 0.4 }] },
] as const satisfies Tissue;
