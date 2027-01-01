/** @central What the stem of every flower is made of. Its sheet is the skin laid flat: aside is the way round it. */
import type { Tissue } from '../tissue.wgsl.ts';

export const STEM_TISSUE = [
  { name: 'blush', like: 'the reddish and pale stretches of a stem that grew in the sun', made: 'mottles', share: 0.12, stands: 0, shades: 0.2, tints: [0.25, 0, 0.02] },
  { name: 'ridge', like: 'the ropes that run up a stem of parsley', made: 'fan', many: 9, crisp: 2, foot: 0.999, stands: 0.16, shades: 0.22, tints: [0.05, 0.05, 0] },
  { name: 'cell', like: 'long cells side by side in the skin of a stem', made: 'net', metres: 0.0006, longer: 9, stands: -0.04, shades: -0.1, tints: [0, 0.02, 0], heeds: [{ of: 1, by: -0.5 }] },
  { name: 'bloom', like: 'the grey dust of wax one can rub off', made: 'domes', metres: 0.00018, longer: 1.4, stands: 0.1, shades: 0.12, tints: [0.02, 0.02, 0.05], heeds: [{ of: 1, by: 0.6 }] },
] as const satisfies Tissue;
