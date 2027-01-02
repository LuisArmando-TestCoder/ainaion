/** @central How the fallen rocks of the rift floor and the deep caves look. They are limestone that came down from the roof, in layers of shape as the walls are. They join the skin of the roots, so they are drawn as finely, wear the same stone and moss, take the same shadows and are stood on like the ground they lie on. */
import { STONE_FORMS } from '../../mappings/geometry/index.ts';
import type { BrokenRockLook } from '../strewn/broken-rocks.ts';

export const CAVE_BOULDERS = {
  strewn: { perSquare: 0.06, level: 0.7, seed: 1901 },
  heaps: { metres: 11, from: -0.05, to: 0.4, noise: 1907 },
  sizes: [0.2, 1.7],
  small: 5,
  squash: [[0.8, 1.25], [0.55, 0.85], [0.75, 1.1]],
  swells: { often: 1.4, by: 0.28 },
  cuts: { count: 5, at: [0.62, 0.86] },
  sunk: 0.3,
  finerFrom: [0.5, 1.1],
  form: STONE_FORMS.limestone,
  offPath: 1.6,
} as const satisfies BrokenRockLook;
