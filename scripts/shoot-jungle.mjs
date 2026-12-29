/** @central Pictures of the jungle on its small stage, preview/jungle.ts. `node scripts/shoot-jungle.mjs <folder> <views> [width] [height]`, where a view is a name of VIEWS below. */
import { shootStage } from './stage-pictures.mjs';

const lineOf = (kind, forms, tall) => ({ alone: { kind, forms }, eye: [200 + (forms - 1) * 35, 5, 90 - 40 - tall * 0.9], target: [200 + (forms - 1) * 35, tall * 0.45, 90] });
const VIEWS = {
  umbrellas: lineOf('umbrella', 3, 85), spires: lineOf('spire', 2, 120), gnarled: lineOf('gnarled', 2, 38),
  edge: { alone: { kind: 'umbrella', forms: 1, at: [326, 90] }, eye: [352, 9, 68], target: [332, 2, 90], hidesGrass: true },
  brink: { alone: { kind: 'gnarled', forms: 1, at: [329, 90] }, eye: [318, 3, 66], target: [334, 0, 90] },
  foot: { alone: { kind: 'umbrella', forms: 1 }, eye: [184, 2.1, 70], target: [200, 6, 90] },
  bark: { alone: { kind: 'umbrella', forms: 1 }, eye: [194, 9, 80], target: [200, 12, 90] },
  close: { alone: { kind: 'spire', forms: 1 }, eye: [196.5, 1.8, 82.5], target: [200, 2.4, 90] },
  crown: { alone: { kind: 'umbrella', forms: 1 }, eye: [186, 34, 66], target: [204, 52, 91] },
  up: { alone: { kind: 'umbrella', forms: 1 }, eye: [192, 1.8, 78], target: [201, 34, 91] },
  far: { alone: { kind: 'umbrella', forms: 1 }, eye: [200, 6, -110], target: [200, 40, 90] },
  leaves: { alone: { kind: 'parasol', forms: 1 }, eye: [200, 2.2, 83], target: [200, 0.9, 90], hidesGrass: true },
  leavesPassed: { alone: { kind: 'parasol', forms: 1 }, eye: [200, 2.2, 83], target: [200, 0.9, 90], hidesGrass: true, being: [200.7, 90] },
  palm: { alone: { kind: 'fern', forms: 1 }, eye: [200, 2.2, 80], target: [200, 2.6, 90], hidesGrass: true },
  palmPassed: { alone: { kind: 'fern', forms: 1 }, eye: [200, 2.2, 80], target: [200, 2.6, 90], hidesGrass: true, being: [200.7, 90] },
  wild: { eye: [235, 1.9, 118], target: [300, 16, 60] }, deep: { eye: [230, 1.9, 60], target: [300, 14, 120] }, over: { eye: [165, 70, 0], target: [280, 30, 120] },
};

await shootStage({ page: 'jungle', name: 'jungle' }, VIEWS);
