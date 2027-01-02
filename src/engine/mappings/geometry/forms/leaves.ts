/** @central What leaves are shaped like. A new leaf is one more row. */
import type { SheetForm } from '../sheet-form.ts';

export const SHEET_LEAVES = {
  blade: { like: 'a beech leaf that hangs a little from its stalk', widest: 0.42, tapers: 0.85, folds: 0.3, bows: 0.16, ripples: { waves: 2.5, stands: 0.16 }, stalk: { long: 0.16, wide: 0.02 }, rows: [1, 4] },
  petal: { like: 'a petal that curls back from the heart of its flower', widest: 0.6, tapers: 0.55, folds: 0.34, bows: 0.3, ripples: { waves: 1.5, stands: 0.12 }, stalk: { long: 0.05, wide: 0.05 }, rows: [1, 3] },
} as const satisfies Readonly<Record<string, SheetForm>>;
