/** @central What leaves are shaped like. A new leaf is one more row. */
import type { SheetForm } from '../sheet-form.ts';

export const SHEET_LEAVES = {
  blade: { like: 'a beech leaf that hangs a little from its stalk', widest: 0.42, tapers: 0.85, folds: 0.3, bows: 0.16, ripples: { waves: 2.5, stands: 0.16 }, stalk: { long: 0.16, wide: 0.02 }, rows: [1, 4] },
} as const satisfies Readonly<Record<string, SheetForm>>;
