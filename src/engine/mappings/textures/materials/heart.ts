/** @central What the heart of every flower is made of: little flowers in the spiral of a sunflower, buds in the middle and open toward the rim, each with its pollen. */
import type { Tissue } from '../tissue.wgsl.ts';

export const HEART_TISSUE = [
  { name: 'ripeness', like: 'rings of a heart that ripens from the rim inward', made: 'mottles', share: 0.55, stands: 0, shades: 0.16, tints: [0.06, 0, -0.05] },
  { name: 'floret', like: 'the little flowers in the heart of a daisy, buds in the middle and cups at the rim', made: 'florets', share: 0.08, stands: 0.34, shades: 0.8, tints: [-0.15, 0.05, 0.25] },
  { name: 'pollen', like: 'grains of pollen that cling to everything', made: 'domes', metres: 0.0007, longer: 1, stands: 0.12, shades: 0.25, tints: [-0.08, 0, 0.12], heeds: [{ of: 1, by: 0.9 }] },
  { name: 'spine', like: 'the rough skin of one grain of pollen', made: 'domes', metres: 0.00016, longer: 1, stands: 0.2, shades: 0.2, tints: [0, 0, 0.04], heeds: [{ of: 1, by: 0.8 }] },
] as const satisfies Tissue;
