/** @central How often the refrain comes back in each kind of place, and how large. A kind names only what differs from WRITING_RULES in writing/bare-walls.ts: `most` is how many a place of that kind may carry and `apart` how far they keep from one another. No wall is named here; the walls are found. */
import type { WritingRules } from '../writing/bare-walls.ts';

export const REFRAIN_PLACES = {
  ruins: { most: 2, apart: 25 },
  caves: { most: 4, apart: 70, letters: [0.7, 0.55, 0.42], widest: 7, uneven: 0.9, clear: 2.6, foot: [1.4, 2.2] },
  gallery: { most: 3, apart: 35, letters: [0.2], widest: 1.8, within: [1.2, 6], clear: 1.2, foot: [1.3], uneven: 0.05 },
  rooms: { most: 1, letters: [0.27, 0.22], widest: 2.4, within: [2.2, 8], uneven: 0.5 },
} as const satisfies Readonly<Record<string, Partial<WritingRules>>>;
