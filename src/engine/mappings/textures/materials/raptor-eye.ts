/** @central The eye of a great bird of prey: a wide pupil in burning amber under a heavy brow. */
import type { Eye } from '../eye.wgsl.ts';

export const RAPTOR_EYE = {
  like: 'the eye of a white-tailed eagle',
  pupil: 0.3,
  iris: 0.74,
  lids: { upper: 0.6, lower: 0.66, narrows: 0.85, soft: 0.09 },
  shadow: 0.72,
  fibres: { many: 34, by: 0.45 },
  paints: { pupil: [0.006, 0.006, 0.008], inner: [0.6, 0.36, 0.1], outer: [0.34, 0.16, 0.04], edge: [0.07, 0.035, 0.015], white: [0.11, 0.07, 0.055], rim: [0.025, 0.02, 0.02] },
} as const satisfies Eye;
